// "Banco" de demonstração sem servidor de banco de dados.
//
// - Cadastros fixos (município, área, participantes, materiais) ficam em constantes.
// - O que muda durante a demonstração (solicitações, coletas, pesagens, lotes)
//   fica num cookie do navegador. Assim cada navegador tem seus próprios dados,
//   que sobrevivem entre requisições mesmo na Vercel (onde a memória do servidor
//   não é confiável), e somem quando o navegador é fechado.
//
// O desenho das tabelas reais continua em supabase/schema.sql.
import "server-only";
import { cookies } from "next/headers";

// ---------------------------------------------------------------- tipos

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
  participante_id: string;
  logradouro: string;
  numero: string;
  cep: string;
  bairro: string;
  municipio: string;
  uf: string;
};

export type Material = { id: string; nome: string };

export type SolicitacaoRow = {
  id: string;
  numero: number;
  gerador_id: string;
  endereco_id: string;
  data_preferida: string;
  turno: "manha" | "tarde";
  status: string;
  grande_volume: boolean;
  itens: { material_id: string; quantidade_sacos: number }[];
};

export type ColetaRow = {
  id: string;
  solicitacao_id: string;
  agente_id: string;
  data_agendada: string;
  status: string;
  rejeito_kg: number | null;
  realizada_em: string | null;
  motivo_nao_realizada: string | null;
};

export type PesagemRow = {
  coleta_id: string;
  material_id: string;
  lote_id: string;
  peso_kg: number;
  data_hora: string;
};

export type LoteRow = {
  id: string;
  numero: number;
  material_id: string;
  peso_total_kg: number;
  status: "aberto" | "disponivel" | "destinado";
};

export type Estado = {
  dia: string; // dia em que o seed foi criado
  proximo: number; // contador para gerar ids e números
  enderecos: Endereco[]; // endereços extras (fluxo "Outro endereço")
  solicitacoes: SolicitacaoRow[];
  coletas: ColetaRow[];
  pesagens: PesagemRow[];
  lotes: LoteRow[];
};

// ---------------------------------------------------------------- cadastros fixos

export const MUNICIPIO = { nome: "Natal", uf: "RN", custo_tonelada_aterro: 120 };

export const AREAS = [{ bairro: "Lagoa Nova", ativa: true, municipio: "Natal", uf: "RN" }];

export const MATERIAIS: Material[] = [
  { id: "metal", nome: "Metal" },
  { id: "papel", nome: "Papel/papelão" },
  { id: "plastico", nome: "Plástico" },
  { id: "vidro", nome: "Vidro" },
];

export const PARTICIPANTES: Participante[] = [
  { id: "coop", perfil: "cooperativa", nome: "Cooperativa Recicla Natal", apelido: null, tipo: null, cooperativa_id: null },
  { id: "ag1", perfil: "agente", nome: "José Ferreira", apelido: "Zé", tipo: null, cooperativa_id: "coop" },
  { id: "ag2", perfil: "agente", nome: "Maria das Dores", apelido: "Dora", tipo: null, cooperativa_id: "coop" },
  { id: "g1", perfil: "gerador", nome: "Condomínio Parque das Dunas", apelido: null, tipo: "condominio", cooperativa_id: null },
  { id: "g2", perfil: "gerador", nome: "Condomínio Residencial Arena", apelido: null, tipo: "condominio", cooperativa_id: null },
  { id: "g3", perfil: "gerador", nome: "Mercadinho Lagoa Nova", apelido: null, tipo: "comercio", cooperativa_id: null },
  // Fora da área: serve para demonstrar o fluxo alternativo da RN01.
  { id: "g4", perfil: "gerador", nome: "Padaria Ponta Negra (fora da área)", apelido: null, tipo: "comercio", cooperativa_id: null },
];

export const ENDERECOS: Endereco[] = [
  { id: "e1", participante_id: "g1", logradouro: "Av. Senador Salgado Filho", numero: "1500", cep: "59056-000", bairro: "Lagoa Nova", municipio: "Natal", uf: "RN" },
  { id: "e2", participante_id: "g2", logradouro: "Rua Raimundo Chaves", numero: "220", cep: "59064-390", bairro: "Lagoa Nova", municipio: "Natal", uf: "RN" },
  { id: "e3", participante_id: "g3", logradouro: "Av. Prudente de Morais", numero: "3100", cep: "59064-630", bairro: "Lagoa Nova", municipio: "Natal", uf: "RN" },
  { id: "e4", participante_id: "g4", logradouro: "Av. Engenheiro Roberto Freire", numero: "800", cep: "59090-000", bairro: "Ponta Negra", municipio: "Natal", uf: "RN" },
];

// ---------------------------------------------------------------- datas

/** Data de hoje no horário de Natal, no formato AAAA-MM-DD. */
export function hoje(): string {
  // en-CA formata datas como AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());
}

function somarDias(iso: string, dias: number) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- seed

/** Dados iniciais da demonstração, sempre com a data de hoje. */
export function seed(): Estado {
  const dia = hoje();
  return {
    dia,
    proximo: 3,
    enderecos: [],
    solicitacoes: [
      // Nº 1: já agendada para HOJE com o agente Zé (demonstra o UC05).
      {
        id: "s1", numero: 1, gerador_id: "g1", endereco_id: "e1", data_preferida: dia, turno: "manha",
        status: "Agendada", grande_volume: false,
        itens: [
          { material_id: "papel", quantidade_sacos: 4 },
          { material_id: "plastico", quantidade_sacos: 3 },
          { material_id: "vidro", quantidade_sacos: 1 },
        ],
      },
      // Nº 2: pendente, para a cooperativa agendar.
      {
        id: "s2", numero: 2, gerador_id: "g2", endereco_id: "e2", data_preferida: somarDias(dia, 1), turno: "tarde",
        status: "Solicitada", grande_volume: false,
        itens: [
          { material_id: "metal", quantidade_sacos: 2 },
          { material_id: "plastico", quantidade_sacos: 5 },
        ],
      },
    ],
    coletas: [
      {
        id: "c1", solicitacao_id: "s1", agente_id: "ag1", data_agendada: dia, status: "Agendada",
        rejeito_kg: null, realizada_em: null, motivo_nao_realizada: null,
      },
    ],
    pesagens: [],
    // Lote de papel com 80 kg: a pesagem do UC05 faz ele passar de 100 kg (RN09).
    lotes: [{ id: "l1", numero: 1, material_id: "papel", peso_total_kg: 80, status: "aberto" }],
  };
}

// ---------------------------------------------------------------- cookie

const COOKIE_ESTADO = "ciclo_estado";
// Cookies aceitam ~4 KB cada; se o estado crescer, ele é dividido em partes.
const TAMANHO_PARTE = 3500;
const MAX_PARTES = 10;

export async function lerEstado(): Promise<Estado> {
  const c = await cookies();
  let texto = "";
  for (let i = 0; i < MAX_PARTES; i++) {
    const parte = c.get(`${COOKIE_ESTADO}_${i}`)?.value;
    if (!parte) break;
    texto += parte;
  }
  if (!texto) return seed();
  try {
    return JSON.parse(Buffer.from(texto, "base64url").toString("utf8")) as Estado;
  } catch {
    return seed();
  }
}

/** Só pode ser chamada dentro de Server Actions (regra do Next para gravar cookies). */
export async function salvarEstado(estado: Estado) {
  const c = await cookies();
  const texto = Buffer.from(JSON.stringify(estado), "utf8").toString("base64url");
  const partes = texto.match(new RegExp(`.{1,${TAMANHO_PARTE}}`, "g")) ?? [];
  if (partes.length > MAX_PARTES) {
    throw new Error("Dados de demonstração cheios. Use “Reiniciar dados de demonstração”.");
  }
  for (let i = 0; i < MAX_PARTES; i++) {
    const nome = `${COOKIE_ESTADO}_${i}`;
    // Sem maxAge: cookie de sessão, some quando o navegador fecha.
    if (i < partes.length) c.set(nome, partes[i], { httpOnly: true, sameSite: "lax", path: "/" });
    else if (c.get(nome)) c.delete(nome);
  }
}

export async function apagarEstado() {
  const c = await cookies();
  for (let i = 0; i < MAX_PARTES; i++) {
    const nome = `${COOKIE_ESTADO}_${i}`;
    if (c.get(nome)) c.delete(nome);
  }
}

/** Gera um id novo (ex.: "s7") e devolve também o número sequencial. */
export function novoId(estado: Estado, prefixo: string) {
  estado.proximo += 1;
  return { id: `${prefixo}${estado.proximo}`, numero: estado.proximo };
}
