// Regras de negócio do Ciclo (RN01–RN14).
// Tudo aqui é função pura: recebe dados, devolve resultado, não acessa o banco.
// Assim as telas e as server actions só chamam estas funções, e os testes
// (tests/regras.test.ts) conseguem verificar cada regra isoladamente.

export const STATUS = {
  SOLICITADA: "Solicitada",
  AGENDADA: "Agendada",
  REALIZADA: "Realizada",
  NAO_REALIZADA: "Nao realizada",
  CANCELADA: "Cancelada",
} as const;

export const LIMITE_SOLICITACOES_ABERTAS = 2;
export const SACOS_MIN = 1;
export const SACOS_GRANDE_VOLUME = 20;
export const PESO_CONFIRMACAO_KG = 500;
export const LOTE_DISPONIVEL_KG = 100;

export type EnderecoLocal = { bairro: string; municipio: string; uf: string };
export type Area = EnderecoLocal & { ativa: boolean };

// Compara textos ignorando maiúsculas, acentos e espaços nas pontas,
// para "Lagoa nova" e "LAGOA NOVA" contarem como o mesmo bairro.
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
}

/** RN01: o endereço precisa estar em uma área atendida ativa. */
export function estaNaArea(endereco: EnderecoLocal, areas: Area[]): boolean {
  return areas.some(
    (a) =>
      a.ativa &&
      normalizar(a.bairro) === normalizar(endereco.bairro) &&
      normalizar(a.municipio) === normalizar(endereco.municipio) &&
      normalizar(a.uf) === normalizar(endereco.uf),
  );
}

/** RN02: só materiais cadastrados como aceitos (papel/papelão, plástico, vidro, metal). */
export function materialAceito(nome: string, aceitos: string[]): boolean {
  return aceitos.some((m) => normalizar(m) === normalizar(nome));
}

/**
 * RN03: volume em sacos de 100 L. Cada material marcado precisa de pelo menos
 * 1 saco (número inteiro). Acima de 20 sacos no total, a solicitação é
 * marcada como "grande volume", mas não é bloqueada.
 */
export function validarSacos(quantidades: number[]): {
  erros: string[];
  total: number;
  grandeVolume: boolean;
} {
  const erros: string[] = [];
  if (quantidades.length === 0) {
    erros.push("Marque pelo menos um material.");
  }
  for (const q of quantidades) {
    if (!Number.isInteger(q) || q < SACOS_MIN) {
      erros.push("Informe pelo menos 1 saco de 100 L para cada material marcado.");
      break;
    }
  }
  const total = quantidades.reduce((soma, q) => soma + q, 0);
  return { erros, total, grandeVolume: total > SACOS_GRANDE_VOLUME };
}

/** RN04: solicitação aberta é a que está Solicitada ou Agendada. */
export function estaAberta(status: string): boolean {
  return status === STATUS.SOLICITADA || status === STATUS.AGENDADA;
}

/** RN04: o gerador pode abrir nova solicitação se tiver menos de 2 abertas. */
export function podeAbrirSolicitacao(statusDasSolicitacoes: string[]): boolean {
  const abertas = statusDasSolicitacoes.filter(estaAberta).length;
  return abertas < LIMITE_SOLICITACOES_ABERTAS;
}

// Datas trafegam como texto "AAAA-MM-DD" para evitar problemas de fuso horário.
function paraData(iso: string): Date {
  return new Date(iso + "T12:00:00Z");
}
function paraIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** UC01 passo 4: a data preferida começa no próximo dia útil (seg. a sex.). */
export function proximoDiaUtil(hojeIso: string): string {
  const d = paraData(hojeIso);
  do {
    d.setUTCDate(d.getUTCDate() + 1);
  } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return paraIso(d);
}

/** UC01 passo 4: data em dia útil e não antes do próximo dia útil. */
export function dataPreferidaValida(dataIso: string, hojeIso: string): boolean {
  const dia = paraData(dataIso).getUTCDay();
  if (dia === 0 || dia === 6) return false;
  return dataIso >= proximoDiaUtil(hojeIso);
}

/**
 * RN07: peso de cada material > 0 kg. Pesos acima de 500 kg não são erro,
 * mas voltam em `precisaConfirmacao` para a tela pedir confirmação.
 */
export function validarPesos(pesos: { material: string; pesoKg: number }[]): {
  erros: string[];
  precisaConfirmacao: string[];
} {
  const erros: string[] = [];
  const precisaConfirmacao: string[] = [];
  if (pesos.length === 0) erros.push("Informe o peso de pelo menos um material.");
  for (const p of pesos) {
    if (!Number.isFinite(p.pesoKg) || p.pesoKg <= 0) {
      erros.push(`O peso de ${p.material} precisa ser maior que 0 kg.`);
    } else if (p.pesoKg > PESO_CONFIRMACAO_KG) {
      precisaConfirmacao.push(p.material);
    }
  }
  return { erros, precisaConfirmacao };
}

/** RN08: o rejeito é pesado à parte e pode ser 0, mas nunca negativo. */
export function rejeitoValido(rejeitoKg: number): boolean {
  return Number.isFinite(rejeitoKg) && rejeitoKg >= 0;
}

/** RN06: coleta realizada precisa de gerador, agente, ao menos uma pesagem e data. */
export function coletaRealizadaCompleta(c: {
  geradorId?: string | null;
  agenteId?: string | null;
  pesagens: { materialId: string; pesoKg: number }[];
  dataHora?: string | null;
}): boolean {
  return Boolean(
    c.geradorId &&
      c.agenteId &&
      c.dataHora &&
      c.pesagens.length > 0 &&
      c.pesagens.every((p) => p.materialId && p.pesoKg > 0),
  );
}

/**
 * RN09: soma o peso ao lote aberto do material. A partir de 100 kg o lote
 * passa a "disponivel" para a indústria.
 */
export function somarAoLote(pesoAtualKg: number, pesoNovoKg: number): {
  pesoTotalKg: number;
  status: "aberto" | "disponivel";
} {
  const pesoTotalKg = Math.round((pesoAtualKg + pesoNovoKg) * 1000) / 1000;
  return {
    pesoTotalKg,
    status: pesoTotalKg >= LOTE_DISPONIVEL_KG ? "disponivel" : "aberto",
  };
}
