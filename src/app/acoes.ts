"use server";
// Server Actions: funções que rodam no servidor e são chamadas pelos formulários.
// Elas NUNCA confiam no navegador: repetem as validações de regras.ts antes de gravar.
// Os dados ficam no mock (src/lib/mock.ts): lerEstado() → altera → salvarEstado().
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { AREAS, ENDERECOS, MATERIAIS, apagarEstado, hoje, lerEstado, novoId, salvarEstado } from "@/lib/mock";
import { COOKIE_USUARIO, usuarioAtual } from "@/lib/dados";
import {
  STATUS,
  coletaRealizadaCompleta,
  dataPreferidaValida,
  estaAberta,
  estaNaArea,
  podeAbrirSolicitacao,
  proximoDiaUtil,
  rejeitoValido,
  somarAoLote,
  validarPesos,
  validarSacos,
} from "@/lib/regras";

// ---------------------------------------------------------------- sessão

export async function selecionarUsuario(id: string) {
  const c = await cookies();
  if (id) c.set(COOKIE_USUARIO, id, { httpOnly: true, sameSite: "lax", path: "/" });
  else c.delete(COOKIE_USUARIO);
  revalidatePath("/", "layout");
}

/** Apaga os dados do navegador; na próxima leitura o seed é recriado com a data de hoje. */
export async function reiniciarDemonstracao() {
  await apagarEstado();
  (await cookies()).delete(COOKIE_USUARIO);
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- UC01

export type NovaSolicitacao = {
  itens: { materialId: string; sacos: number }[];
  dataPreferida: string;
  turno: "manha" | "tarde";
  // Preenchido só no fluxo alternativo "Outro endereço".
  outroEndereco?: { logradouro: string; numero: string; cep: string; bairro: string } | null;
};

export type ResultadoSolicitacao =
  | { ok: true; numero: number; grandeVolume: boolean }
  | { ok: false; erros: string[]; abertas?: { numero: number; status: string }[] };

export async function solicitarColeta(dados: NovaSolicitacao): Promise<ResultadoSolicitacao> {
  const gerador = await usuarioAtual();
  if (!gerador || gerador.perfil !== "gerador") {
    return { ok: false, erros: ["Escolha um gerador no seletor do topo da tela."] };
  }
  const estado = await lerEstado();

  // RN02: só materiais cadastrados.
  if (dados.itens.some((i) => !MATERIAIS.some((m) => m.id === i.materialId))) {
    return { ok: false, erros: ["Esse material não é recolhido no piloto. Leve-o ao ecoponto municipal."] };
  }

  // RN03: sacos de 100 L.
  const sacos = validarSacos(dados.itens.map((i) => i.sacos));
  const erros = [...sacos.erros];

  // Passo 4: data a partir do próximo dia útil.
  if (!dataPreferidaValida(dados.dataPreferida, hoje())) {
    erros.push(`Escolha um dia útil a partir de ${formatarData(proximoDiaUtil(hoje()))}.`);
  }
  if (dados.turno !== "manha" && dados.turno !== "tarde") erros.push("Escolha o turno.");

  // RN01: endereço dentro da área atendida.
  const outro = dados.outroEndereco;
  const cadastrado = ENDERECOS.find((e) => e.participante_id === gerador.id);
  const usado = outro ? { ...outro, municipio: "Natal", uf: "RN" } : cadastrado;
  if (!usado) {
    erros.push("Cadastre um endereço antes de solicitar coleta.");
  } else if (!estaNaArea(usado, AREAS)) {
    erros.push(`Só atendemos o bairro ${AREAS.filter((a) => a.ativa).map((a) => a.bairro).join(", ")}. Verifique o endereço.`);
  }
  if (outro && (!outro.logradouro.trim() || !outro.numero.trim() || !outro.cep.trim())) {
    erros.push("Preencha rua, número e CEP do endereço.");
  }

  // RN04: no máximo 2 solicitações abertas.
  const doGerador = estado.solicitacoes.filter((s) => s.gerador_id === gerador.id);
  if (!podeAbrirSolicitacao(doGerador.map((s) => s.status))) {
    return {
      ok: false,
      erros: ["Você já tem 2 solicitações abertas. Aguarde a coleta de uma delas para pedir outra."],
      abertas: doGerador.filter((s) => estaAberta(s.status)).map((s) => ({ numero: s.numero, status: s.status })),
    };
  }

  if (erros.length > 0) return { ok: false, erros };

  // Fluxo alternativo "Outro endereço": guarda o novo endereço.
  let enderecoId = cadastrado!.id;
  if (outro) {
    enderecoId = novoId(estado, "e").id;
    estado.enderecos.push({
      id: enderecoId,
      participante_id: gerador.id,
      logradouro: outro.logradouro.trim(),
      numero: outro.numero.trim(),
      cep: outro.cep.trim(),
      bairro: outro.bairro.trim(),
      municipio: "Natal",
      uf: "RN",
    });
  }

  const numero = Math.max(0, ...estado.solicitacoes.map((s) => s.numero)) + 1;
  estado.solicitacoes.push({
    id: novoId(estado, "s").id,
    numero,
    gerador_id: gerador.id,
    endereco_id: enderecoId,
    data_preferida: dados.dataPreferida,
    turno: dados.turno,
    status: STATUS.SOLICITADA,
    grande_volume: sacos.grandeVolume,
    itens: dados.itens.map((i) => ({ material_id: i.materialId, quantidade_sacos: i.sacos })),
  });
  await salvarEstado(estado);
  // Sem revalidatePath aqui: recarregar a página agora trocaria a tela de
  // confirmação (ex.: pelo aviso da RN04). As páginas são dinâmicas e
  // buscam os dados novos quando o usuário navega.
  return { ok: true, numero, grandeVolume: sacos.grandeVolume };
}

// ---------------------------------------------------------------- agendamento mínimo (UC03)

export async function agendarColeta(formData: FormData) {
  const coop = await usuarioAtual();
  if (!coop || coop.perfil !== "cooperativa") throw new Error("Escolha a cooperativa no seletor.");
  const solicitacaoId = String(formData.get("solicitacaoId"));
  const agenteId = String(formData.get("agenteId"));
  const data = String(formData.get("data"));
  if (!agenteId || !data) throw new Error("Escolha o agente e a data.");

  const estado = await lerEstado();
  const solicitacao = estado.solicitacoes.find((s) => s.id === solicitacaoId);
  if (!solicitacao || solicitacao.status !== STATUS.SOLICITADA) return;

  // 1 solicitação → 0..1 coleta: se ela já teve coleta "Nao realizada", reaproveita.
  const existente = estado.coletas.find((c) => c.solicitacao_id === solicitacaoId);
  if (existente) {
    Object.assign(existente, {
      agente_id: agenteId,
      data_agendada: data,
      status: STATUS.AGENDADA,
      motivo_nao_realizada: null,
    });
  } else {
    estado.coletas.push({
      id: novoId(estado, "c").id,
      solicitacao_id: solicitacaoId,
      agente_id: agenteId,
      data_agendada: data,
      status: STATUS.AGENDADA,
      rejeito_kg: null,
      realizada_em: null,
      motivo_nao_realizada: null,
    });
  }
  solicitacao.status = STATUS.AGENDADA;
  await salvarEstado(estado);
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- UC05

export type DadosPesagem = {
  coletaId: string;
  pesos: { materialId: string; pesoKg: number }[];
  rejeitoKg: number;
  confirmouAcima500: boolean;
  // RN14: quando a pesagem foi feita "sem internet", vale o horário do registro.
  registradaEm?: string;
};

export type ResultadoPesagem =
  | {
      ok: true;
      lotes: { numero: number; material: string; antes: number; depois: number; status: string }[];
    }
  | { ok: false; erros: string[]; precisaConfirmacao?: string[] };

async function coletaDoAgente(coletaId: string) {
  const agente = await usuarioAtual();
  if (!agente || agente.perfil !== "agente") {
    return { erro: "Escolha um agente de coleta no seletor do topo da tela." } as const;
  }
  const estado = await lerEstado();
  const coleta = estado.coletas.find((c) => c.id === coletaId);
  if (!coleta || coleta.agente_id !== agente.id) {
    return { erro: "Essa coleta não está atribuída a você." } as const;
  }
  if (coleta.status !== STATUS.AGENDADA) {
    return { erro: `Essa coleta já está com status "${coleta.status}".` } as const;
  }
  const solicitacao = estado.solicitacoes.find((s) => s.id === coleta.solicitacao_id)!;
  return { agente, estado, coleta, solicitacao } as const;
}

export async function registrarPesagem(dados: DadosPesagem): Promise<ResultadoPesagem> {
  const r = await coletaDoAgente(dados.coletaId);
  if ("erro" in r) return { ok: false, erros: [r.erro!] };
  const { agente, estado, coleta, solicitacao } = r;

  const nomeDe = (id: string) => MATERIAIS.find((m) => m.id === id)?.nome ?? "material";
  if (dados.pesos.some((p) => !MATERIAIS.some((m) => m.id === p.materialId))) {
    return { ok: false, erros: ["Material desconhecido."] };
  }

  // RN07: peso > 0; acima de 500 kg precisa de confirmação.
  const v = validarPesos(dados.pesos.map((p) => ({ material: nomeDe(p.materialId), pesoKg: p.pesoKg })));
  const erros = [...v.erros];
  // RN08: rejeito separado, >= 0.
  if (!rejeitoValido(dados.rejeitoKg)) erros.push("O rejeito não pode ser negativo. Use 0 se não houver.");
  if (new Set(dados.pesos.map((p) => p.materialId)).size !== dados.pesos.length) {
    erros.push("Cada material deve aparecer uma vez só.");
  }
  if (erros.length > 0) return { ok: false, erros };
  if (v.precisaConfirmacao.length > 0 && !dados.confirmouAcima500) {
    return {
      ok: false,
      erros: [`Peso acima de 500 kg em: ${v.precisaConfirmacao.join(", ")}. Confirme ou corrija.`],
      precisaConfirmacao: v.precisaConfirmacao,
    };
  }

  const dataHora = dados.registradaEm ?? new Date().toISOString();

  // RN06: confere se a coleta realizada terá todos os dados obrigatórios.
  if (
    !coletaRealizadaCompleta({
      geradorId: solicitacao.gerador_id,
      agenteId: agente.id,
      dataHora,
      pesagens: dados.pesos,
    })
  ) {
    return { ok: false, erros: ["Faltam dados obrigatórios da coleta. Revise os pesos."] };
  }

  // RN09: soma cada peso ao lote do material que ainda não foi destinado.
  // "Lote aberto" aqui = status aberto ou disponivel: ele continua recebendo peso
  // até a cooperativa registrar o destino (UC06, fora do protótipo).
  const lotes: { numero: number; material: string; antes: number; depois: number; status: string }[] = [];
  for (const p of dados.pesos) {
    let lote = estado.lotes.find((l) => l.material_id === p.materialId && l.status !== "destinado");
    if (!lote) {
      lote = {
        id: novoId(estado, "l").id,
        numero: Math.max(0, ...estado.lotes.map((l) => l.numero)) + 1,
        material_id: p.materialId,
        peso_total_kg: 0,
        status: "aberto",
      };
      estado.lotes.push(lote);
    }
    const antes = lote.peso_total_kg;
    const novo = somarAoLote(antes, p.pesoKg);
    lote.peso_total_kg = novo.pesoTotalKg;
    lote.status = novo.status;
    estado.pesagens.push({
      coleta_id: coleta.id,
      material_id: p.materialId,
      lote_id: lote.id,
      peso_kg: p.pesoKg,
      data_hora: dataHora,
    });
    lotes.push({ numero: lote.numero, material: nomeDe(p.materialId), antes, depois: novo.pesoTotalKg, status: novo.status });
  }

  coleta.status = STATUS.REALIZADA;
  coleta.rejeito_kg = dados.rejeitoKg;
  coleta.realizada_em = dataHora;
  solicitacao.status = STATUS.REALIZADA;
  await salvarEstado(estado);
  // Sem revalidatePath aqui: recarregar a página agora trocaria a tela de
  // confirmação (ex.: pelo aviso da RN04). As páginas são dinâmicas e
  // buscam os dados novos quando o usuário navega.
  return { ok: true, lotes };
}

/** UC05 fluxo alternativo: coleta não realizada volta para a agenda da cooperativa. */
export async function marcarNaoRealizada(coletaId: string, motivo: string) {
  if (!motivo) return { ok: false as const, erros: ["Escolha o motivo."] };
  const r = await coletaDoAgente(coletaId);
  if ("erro" in r) return { ok: false as const, erros: [r.erro!] };
  r.coleta.status = STATUS.NAO_REALIZADA;
  r.coleta.motivo_nao_realizada = motivo;
  r.solicitacao.status = STATUS.SOLICITADA;
  await salvarEstado(r.estado);
  return { ok: true as const };
}

function formatarData(iso: string) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}
