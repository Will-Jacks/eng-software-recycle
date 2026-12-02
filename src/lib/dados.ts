// Leituras usadas pelas páginas. Os dados vêm do mock (src/lib/mock.ts);
// as escritas ficam em src/app/acoes.ts.
// As funções devolvem objetos já "juntados" (solicitação com endereço, itens,
// coleta...), como faria uma consulta com JOIN num banco de verdade.
import "server-only";
import { cookies } from "next/headers";
import {
  AREAS,
  ENDERECOS,
  MATERIAIS,
  PARTICIPANTES,
  hoje,
  lerEstado,
  type ColetaRow,
  type Endereco,
  type Estado,
  type Material,
  type Participante,
  type SolicitacaoRow,
} from "./mock";

export { hoje };
export type { Endereco, Material, Participante };

export const COOKIE_USUARIO = "ciclo_usuario";

/** Substitui o login (RNF01): o usuário é escolhido no seletor do topo e fica num cookie. */
export async function usuarioAtual(): Promise<Participante | null> {
  const id = (await cookies()).get(COOKIE_USUARIO)?.value;
  return PARTICIPANTES.find((p) => p.id === id) ?? null;
}

export async function participantesParaSeletor(): Promise<Participante[]> {
  return PARTICIPANTES.filter((p) => ["gerador", "cooperativa", "agente"].includes(p.perfil));
}

export async function materiais(): Promise<Material[]> {
  return MATERIAIS;
}

export async function areasAtendidas() {
  return AREAS;
}

export function participante(id: string) {
  return PARTICIPANTES.find((p) => p.id === id)!;
}

export function material(id: string) {
  return MATERIAIS.find((m) => m.id === id)!;
}

export function enderecoPorId(estado: Estado, id: string): Endereco {
  return [...ENDERECOS, ...estado.enderecos].find((e) => e.id === id)!;
}

export async function enderecoDoGerador(geradorId: string): Promise<Endereco | null> {
  return ENDERECOS.find((e) => e.participante_id === geradorId) ?? null;
}

// ---------------------------------------------------------------- solicitações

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

function montarSolicitacao(estado: Estado, s: SolicitacaoRow): SolicitacaoResumo {
  const c = estado.coletas.find((x) => x.solicitacao_id === s.id);
  return {
    id: s.id,
    numero: s.numero,
    data_preferida: s.data_preferida,
    turno: s.turno,
    status: s.status,
    grande_volume: s.grande_volume,
    endereco: enderecoPorId(estado, s.endereco_id),
    gerador: { nome: participante(s.gerador_id).nome },
    item_solicitacao: s.itens.map((i) => ({ quantidade_sacos: i.quantidade_sacos, material: material(i.material_id) })),
    coleta: c
      ? {
          data_agendada: c.data_agendada,
          status: c.status,
          motivo_nao_realizada: c.motivo_nao_realizada,
          agente: participante(c.agente_id),
        }
      : null,
  };
}

export async function solicitacoesDoGerador(geradorId: string): Promise<SolicitacaoResumo[]> {
  const estado = await lerEstado();
  return estado.solicitacoes
    .filter((s) => s.gerador_id === geradorId)
    .sort((a, b) => b.numero - a.numero)
    .map((s) => montarSolicitacao(estado, s));
}

async function solicitacoesComStatus(status: string) {
  const estado = await lerEstado();
  return estado.solicitacoes
    .filter((s) => s.status === status)
    .sort((a, b) => a.data_preferida.localeCompare(b.data_preferida))
    .map((s) => montarSolicitacao(estado, s));
}

export const solicitacoesPendentes = () => solicitacoesComStatus("Solicitada");
export const solicitacoesAgendadas = () => solicitacoesComStatus("Agendada");

export async function agentesDaCooperativa(cooperativaId: string): Promise<Participante[]> {
  return PARTICIPANTES.filter((p) => p.perfil === "agente" && p.cooperativa_id === cooperativaId);
}

// ---------------------------------------------------------------- coletas

export type ColetaDoDia = {
  id: string;
  agente_id: string;
  data_agendada: string;
  status: string;
  rejeito_kg: number | null;
  realizada_em: string | null;
  motivo_nao_realizada: string | null;
  solicitacao: {
    numero: number;
    turno: string;
    endereco: Endereco;
    gerador: { nome: string };
    item_solicitacao: { quantidade_sacos: number; material: Material }[];
  };
  pesagem: {
    peso_kg: number;
    material: Material;
    lote: { numero: number; peso_total_kg: number; status: string };
  }[];
};

function montarColeta(estado: Estado, c: ColetaRow): ColetaDoDia {
  const s = montarSolicitacao(estado, estado.solicitacoes.find((x) => x.id === c.solicitacao_id)!);
  return {
    id: c.id,
    agente_id: c.agente_id,
    data_agendada: c.data_agendada,
    status: c.status,
    rejeito_kg: c.rejeito_kg,
    realizada_em: c.realizada_em,
    motivo_nao_realizada: c.motivo_nao_realizada,
    solicitacao: s,
    pesagem: estado.pesagens
      .filter((p) => p.coleta_id === c.id)
      .map((p) => ({
        peso_kg: p.peso_kg,
        material: material(p.material_id),
        lote: estado.lotes.find((l) => l.id === p.lote_id)!,
      })),
  };
}

/** UC04 mínimo: coletas atribuídas ao agente com data de hoje. */
export async function coletasDoDia(agenteId: string): Promise<ColetaDoDia[]> {
  const estado = await lerEstado();
  const dia = hoje();
  return estado.coletas
    .filter((c) => c.agente_id === agenteId && c.data_agendada === dia)
    .sort((a, b) => a.status.localeCompare(b.status))
    .map((c) => montarColeta(estado, c));
}

export async function coletaPorId(id: string): Promise<ColetaDoDia | null> {
  const estado = await lerEstado();
  const c = estado.coletas.find((x) => x.id === id);
  return c ? montarColeta(estado, c) : null;
}
