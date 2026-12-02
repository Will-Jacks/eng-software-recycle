// Leituras do banco usadas pelas páginas. As escritas ficam em src/app/acoes.ts.
import "server-only";
import { cookies } from "next/headers";
import { db } from "./supabase";

export type Participante = {
  id: string;
  perfil: "gerador" | "cooperativa" | "agente" | "industria" | "gestor";
  nome: string;
  apelido: string | null;
  tipo: string | null;
  cooperativa_id: string | null;
};

export type Endereco = {
  id: string;
  logradouro: string;
  numero: string;
  cep: string;
  bairro: string;
  municipio: string;
  uf: string;
};

export type Material = { id: string; nome: string };

export const COOKIE_USUARIO = "ciclo_usuario";

/** Data de hoje no horário de Natal, no formato AAAA-MM-DD. */
export function hoje(): string {
  // en-CA formata datas como AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
}

/** Lança erro legível quando o Supabase devolve erro. */
export function verificar<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/** Substitui o login (RNF01): o usuário é escolhido no seletor do topo e fica num cookie. */
export async function usuarioAtual(): Promise<Participante | null> {
  const id = (await cookies()).get(COOKIE_USUARIO)?.value;
  if (!id) return null;
  const { data } = await db().from("participante").select("*").eq("id", id).maybeSingle();
  return (data as Participante) ?? null;
}

export async function participantesParaSeletor(): Promise<Participante[]> {
  const r = await db()
    .from("participante")
    .select("*")
    .in("perfil", ["gerador", "cooperativa", "agente"])
    .order("perfil")
    .order("nome");
  return verificar(r) as Participante[];
}

export async function materiais(): Promise<Material[]> {
  return verificar(await db().from("material").select("id, nome").order("nome")) as Material[];
}

export async function areasAtendidas() {
  const r = await db().from("area_atendida").select("bairro, ativa, municipio(nome, uf)");
  const linhas = verificar(r) as unknown as {
    bairro: string;
    ativa: boolean;
    municipio: { nome: string; uf: string };
  }[];
  return linhas.map((a) => ({
    bairro: a.bairro,
    ativa: a.ativa,
    municipio: a.municipio.nome,
    uf: a.municipio.uf,
  }));
}

export async function enderecoDoGerador(geradorId: string): Promise<Endereco | null> {
  const r = await db()
    .from("endereco")
    .select("*")
    .eq("participante_id", geradorId)
    .order("id")
    .limit(1)
    .maybeSingle();
  return (verificar(r) as Endereco) ?? null;
}

export type SolicitacaoResumo = {
  id: string;
  numero: number;
  data_preferida: string;
  turno: string;
  status: string;
  grande_volume: boolean;
  endereco: Endereco;
  gerador: { nome: string };
  item_solicitacao: { quantidade_sacos: number; material: Material }[];
  coleta: {
    data_agendada: string;
    status: string;
    motivo_nao_realizada: string | null;
    agente: { nome: string; apelido: string | null };
  } | null;
};

const SELECT_SOLICITACAO = `
  id, numero, data_preferida, turno, status, grande_volume,
  endereco(*), gerador:participante!solicitacao_coleta_gerador_id_fkey(nome),
  item_solicitacao(quantidade_sacos, material(id, nome)),
  coleta(data_agendada, status, motivo_nao_realizada,
         agente:participante!coleta_agente_id_fkey(nome, apelido))
`;

export async function solicitacoesDoGerador(geradorId: string): Promise<SolicitacaoResumo[]> {
  const r = await db()
    .from("solicitacao_coleta")
    .select(SELECT_SOLICITACAO)
    .eq("gerador_id", geradorId)
    .order("numero", { ascending: false });
  return verificar(r) as unknown as SolicitacaoResumo[];
}

export async function solicitacoesPendentes(): Promise<SolicitacaoResumo[]> {
  const r = await db()
    .from("solicitacao_coleta")
    .select(SELECT_SOLICITACAO)
    .eq("status", "Solicitada")
    .order("data_preferida");
  return verificar(r) as unknown as SolicitacaoResumo[];
}

export async function solicitacoesAgendadas(): Promise<SolicitacaoResumo[]> {
  const r = await db()
    .from("solicitacao_coleta")
    .select(SELECT_SOLICITACAO)
    .eq("status", "Agendada")
    .order("data_preferida");
  return verificar(r) as unknown as SolicitacaoResumo[];
}

export async function agentesDaCooperativa(cooperativaId: string): Promise<Participante[]> {
  const r = await db()
    .from("participante")
    .select("*")
    .eq("perfil", "agente")
    .eq("cooperativa_id", cooperativaId)
    .order("nome");
  return verificar(r) as Participante[];
}

export type ColetaDoDia = {
  id: string;
  data_agendada: string;
  status: string;
  rejeito_kg: number | null;
  realizada_em: string | null;
  solicitacao: {
    numero: number;
    turno: string;
    endereco: Endereco;
    gerador: { nome: string };
    item_solicitacao: { quantidade_sacos: number; material: Material }[];
  };
  pesagem: { peso_kg: number; material: Material }[];
};

const SELECT_COLETA = `
  id, data_agendada, status, rejeito_kg, realizada_em,
  solicitacao:solicitacao_coleta(numero, turno, endereco(*),
    gerador:participante!solicitacao_coleta_gerador_id_fkey(nome),
    item_solicitacao(quantidade_sacos, material(id, nome))),
  pesagem(peso_kg, material(id, nome))
`;

/** UC04 mínimo: coletas atribuídas ao agente com data de hoje. */
export async function coletasDoDia(agenteId: string): Promise<ColetaDoDia[]> {
  const r = await db()
    .from("coleta")
    .select(SELECT_COLETA)
    .eq("agente_id", agenteId)
    .eq("data_agendada", hoje())
    .order("status");
  return verificar(r) as unknown as ColetaDoDia[];
}

export async function coletaPorId(id: string): Promise<(ColetaDoDia & { agente_id: string }) | null> {
  const r = await db()
    .from("coleta")
    .select(SELECT_COLETA + ", agente_id")
    .eq("id", id)
    .maybeSingle();
  return verificar(r) as unknown as (ColetaDoDia & { agente_id: string }) | null;
}
