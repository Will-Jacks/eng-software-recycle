"use server";
// Server Actions: funções que rodam no servidor e são chamadas pelos formulários.
// Elas NUNCA confiam no navegador: repetem as validações de regras.ts antes de gravar.
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import {
  COOKIE_USUARIO,
  areasAtendidas,
  enderecoDoGerador,
  hoje,
  materiais,
  usuarioAtual,
  verificar,
} from "@/lib/dados";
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

export async function reiniciarDemonstracao() {
  verificar(await db().rpc("resetar_demo"));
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

  // RN02: só materiais cadastrados.
  const aceitos = await materiais();
  const idsAceitos = new Set(aceitos.map((m) => m.id));
  if (dados.itens.some((i) => !idsAceitos.has(i.materialId))) {
    return { ok: false, erros: ["Esse material não é recolhido no piloto. Leve-o ao ecoponto municipal."] };
  }

  // RN03: sacos de 100 L.
  const sacos = validarSacos(dados.itens.map((i) => i.sacos));
  const erros = [...sacos.erros];

  // Passo 4: data a partir do próximo dia útil.
  if (!dataPreferidaValida(dados.dataPreferida, hoje())) {
    erros.push(
      `Escolha um dia útil a partir de ${formatarData(proximoDiaUtil(hoje()))}.`,
    );
  }
  if (dados.turno !== "manha" && dados.turno !== "tarde") erros.push("Escolha o turno.");

  // RN01: endereço dentro da área atendida.
  const areas = await areasAtendidas();
  const outro = dados.outroEndereco;
  const enderecoCadastrado = await enderecoDoGerador(gerador.id);
  const enderecoUsado = outro
    ? { ...outro, municipio: "Natal", uf: "RN" }
    : enderecoCadastrado;
  if (!enderecoUsado) {
    erros.push("Cadastre um endereço antes de solicitar coleta.");
  } else if (!estaNaArea(enderecoUsado, areas)) {
    erros.push(`Só atendemos o bairro ${areas.filter((a) => a.ativa).map((a) => a.bairro).join(", ")}. Verifique o endereço.`);
  }
  if (outro && (!outro.logradouro.trim() || !outro.numero.trim() || !outro.cep.trim())) {
    erros.push("Preencha rua, número e CEP do endereço.");
  }

  // RN04: no máximo 2 solicitações abertas.
  const existentes = verificar(
    await db().from("solicitacao_coleta").select("numero, status").eq("gerador_id", gerador.id),
  ) as { numero: number; status: string }[];
  if (!podeAbrirSolicitacao(existentes.map((s) => s.status))) {
    return {
      ok: false,
      erros: ["Você já tem 2 solicitações abertas. Aguarde a coleta de uma delas para pedir outra."],
      abertas: existentes.filter((s) => estaAberta(s.status)),
    };
  }

  if (erros.length > 0) return { ok: false, erros };

  // Fluxo alternativo "Outro endereço": grava o novo endereço do gerador.
  let enderecoId = enderecoCadastrado?.id;
  if (outro) {
    const area = verificar(
      await db().from("area_atendida").select("id").ilike("bairro", outro.bairro.trim()).maybeSingle(),
    ) as { id: string } | null;
    const novo = verificar(
      await db()
        .from("endereco")
        .insert({
          participante_id: gerador.id,
          logradouro: outro.logradouro.trim(),
          numero: outro.numero.trim(),
          cep: outro.cep.trim(),
          bairro: outro.bairro.trim(),
          municipio: "Natal",
          uf: "RN",
          area_id: area?.id ?? null,
        })
        .select("id")
        .single(),
    ) as { id: string };
    enderecoId = novo.id;
  }

  const solicitacao = verificar(
    await db()
      .from("solicitacao_coleta")
      .insert({
        gerador_id: gerador.id,
        endereco_id: enderecoId,
        data_preferida: dados.dataPreferida,
        turno: dados.turno,
        status: STATUS.SOLICITADA,
        grande_volume: sacos.grandeVolume,
      })
      .select("id, numero")
      .single(),
  ) as { id: string; numero: number };

  verificar(
    await db().from("item_solicitacao").insert(
      dados.itens.map((i) => ({
        solicitacao_id: solicitacao.id,
        material_id: i.materialId,
        quantidade_sacos: i.sacos,
      })),
    ),
  );

  revalidatePath("/", "layout");
  return { ok: true, numero: solicitacao.numero, grandeVolume: sacos.grandeVolume };
}

// ---------------------------------------------------------------- agendamento mínimo (UC03)

export async function agendarColeta(formData: FormData) {
  const coop = await usuarioAtual();
  if (!coop || coop.perfil !== "cooperativa") throw new Error("Escolha a cooperativa no seletor.");
  const solicitacaoId = String(formData.get("solicitacaoId"));
  const agenteId = String(formData.get("agenteId"));
  const data = String(formData.get("data"));
  if (!agenteId || !data) throw new Error("Escolha o agente e a data.");

  // 1 solicitação → 0..1 coleta: se ela já teve coleta "Nao realizada", reaproveita a linha.
  verificar(
    await db().from("coleta").upsert(
      {
        solicitacao_id: solicitacaoId,
        cooperativa_id: coop.id,
        agente_id: agenteId,
        data_agendada: data,
        status: STATUS.AGENDADA,
        motivo_nao_realizada: null,
      },
      { onConflict: "solicitacao_id" },
    ),
  );
  verificar(
    await db().from("solicitacao_coleta").update({ status: STATUS.AGENDADA }).eq("id", solicitacaoId),
  );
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
  const coleta = verificar(
    await db()
      .from("coleta")
      .select("id, agente_id, status, solicitacao_id, solicitacao:solicitacao_coleta(gerador_id)")
      .eq("id", coletaId)
      .maybeSingle(),
  ) as unknown as {
    id: string;
    agente_id: string;
    status: string;
    solicitacao_id: string;
    solicitacao: { gerador_id: string };
  } | null;
  if (!coleta || coleta.agente_id !== agente.id) {
    return { erro: "Essa coleta não está atribuída a você." } as const;
  }
  if (coleta.status !== STATUS.AGENDADA) {
    return { erro: `Essa coleta já está com status "${coleta.status}".` } as const;
  }
  return { agente, coleta } as const;
}

export async function registrarPesagem(dados: DadosPesagem): Promise<ResultadoPesagem> {
  const r = await coletaDoAgente(dados.coletaId);
  if ("erro" in r) return { ok: false, erros: [r.erro!] };
  const { agente, coleta } = r;

  const lista = await materiais();
  const nomeDe = (id: string) => lista.find((m) => m.id === id)?.nome ?? "material";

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
      geradorId: coleta.solicitacao.gerador_id,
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
    let lote = verificar(
      await db()
        .from("lote")
        .select("id, numero, peso_total_kg")
        .eq("material_id", p.materialId)
        .in("status", ["aberto", "disponivel"])
        .order("numero")
        .limit(1)
        .maybeSingle(),
    ) as { id: string; numero: number; peso_total_kg: number } | null;
    if (!lote) {
      lote = verificar(
        await db()
          .from("lote")
          .insert({ material_id: p.materialId })
          .select("id, numero, peso_total_kg")
          .single(),
      ) as { id: string; numero: number; peso_total_kg: number };
    }
    const antes = Number(lote.peso_total_kg);
    const novo = somarAoLote(antes, p.pesoKg);
    verificar(
      await db()
        .from("lote")
        .update({ peso_total_kg: novo.pesoTotalKg, status: novo.status })
        .eq("id", lote.id),
    );
    verificar(
      await db().from("pesagem").insert({
        coleta_id: coleta.id,
        material_id: p.materialId,
        lote_id: lote.id,
        peso_kg: p.pesoKg,
        data_hora: dataHora,
      }),
    );
    lotes.push({
      numero: lote.numero,
      material: nomeDe(p.materialId),
      antes,
      depois: novo.pesoTotalKg,
      status: novo.status,
    });
  }

  verificar(
    await db()
      .from("coleta")
      .update({ status: STATUS.REALIZADA, rejeito_kg: dados.rejeitoKg, realizada_em: dataHora })
      .eq("id", coleta.id),
  );
  verificar(
    await db()
      .from("solicitacao_coleta")
      .update({ status: STATUS.REALIZADA })
      .eq("id", coleta.solicitacao_id),
  );

  revalidatePath("/", "layout");
  return { ok: true, lotes };
}

/** UC05 fluxo alternativo: coleta não realizada volta para a agenda da cooperativa. */
export async function marcarNaoRealizada(coletaId: string, motivo: string) {
  if (!motivo) return { ok: false as const, erros: ["Escolha o motivo."] };
  const r = await coletaDoAgente(coletaId);
  if ("erro" in r) return { ok: false as const, erros: [r.erro!] };
  verificar(
    await db()
      .from("coleta")
      .update({ status: STATUS.NAO_REALIZADA, motivo_nao_realizada: motivo })
      .eq("id", coletaId),
  );
  verificar(
    await db()
      .from("solicitacao_coleta")
      .update({ status: STATUS.SOLICITADA })
      .eq("id", r.coleta.solicitacao_id),
  );
  revalidatePath("/", "layout");
  return { ok: true as const };
}

function formatarData(iso: string) {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}
