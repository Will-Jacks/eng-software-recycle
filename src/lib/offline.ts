// RN14 simulada: pesagens feitas "sem internet" ficam no localStorage do aparelho
// com o horário do registro, até o agente tocar em "Enviar agora".
// Não é sincronização offline de verdade (o CLAUDE.md pede só a simulação).
import type { DadosPesagem } from "@/app/acoes";

const CHAVE = "ciclo_pesagens_pendentes";

export type PesagemPendente = DadosPesagem & { descricao: string };

// Texto bruto guardado; usado com useSyncExternalStore (precisa de valor estável).
export function textoPendentes(): string {
  return localStorage.getItem(CHAVE) ?? "[]";
}

// Avisa os componentes quando a lista muda nesta aba.
export function observarPendentes(aviso: () => void) {
  window.addEventListener("ciclo-pendentes", aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener("ciclo-pendentes", aviso);
    window.removeEventListener("storage", aviso);
  };
}

function gravar(lista: PesagemPendente[]) {
  localStorage.setItem(CHAVE, JSON.stringify(lista));
  window.dispatchEvent(new Event("ciclo-pendentes"));
}

export function lerPendentes(): PesagemPendente[] {
  try {
    return JSON.parse(textoPendentes());
  } catch {
    return [];
  }
}

export function salvarPendente(p: PesagemPendente) {
  const lista = lerPendentes().filter((x) => x.coletaId !== p.coletaId);
  gravar([...lista, p]);
}

export function removerPendente(coletaId: string) {
  gravar(lerPendentes().filter((x) => x.coletaId !== coletaId));
}
