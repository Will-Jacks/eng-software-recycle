// UC05 – Registrar pesagem. Confere as pré-condições no servidor e entrega o
// formulário interativo (FormPesagem) com os materiais solicitados.
// Depois de confirmar, a própria página mostra o resultado (coleta "Realizada"),
// porque o Next renderiza a página de novo quando a ação grava o cookie.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { coletaPorId, hoje, materiais, usuarioAtual } from "@/lib/dados";
import { Alerta, PilulaMaterial, TURNO, kg } from "@/componentes/ui";
import { FormPesagem } from "./FormPesagem";

export default async function PaginaPesagem({ params }: PageProps<"/agente/coleta/[id]">) {
  const { id } = await params;
  const agente = await usuarioAtual();
  if (!agente || agente.perfil !== "agente") redirect("/");
  const [coleta, lista] = await Promise.all([coletaPorId(id), materiais()]);
  if (!coleta || coleta.agente_id !== agente.id) notFound();

  const e = coleta.solicitacao.endereco;
  const voltar = (
    <Link href="/agente" className="btn-primario w-full">Voltar às coletas do dia</Link>
  );

  let conteudo: React.ReactNode;
  if (coleta.status === "Realizada") {
    const total = coleta.pesagem.reduce((s, p) => s + p.peso_kg, 0);
    conteudo = (
      <div className="space-y-4">
        <Alerta tipo="ok">
          <p className="font-semibold">Coleta realizada! Pesos registrados.</p>
        </Alerta>
        <div className="cartao space-y-2">
          <h2 className="font-semibold">Pesos e lotes</h2>
          {coleta.pesagem.map((p) => (
            <div key={p.material.id} className="flex flex-wrap items-center justify-between gap-1 text-sm">
              <PilulaMaterial nome={p.material.nome} extra={kg(p.peso_kg)} />
              <span>
                lote {p.lote.numero}: <b>{kg(p.lote.peso_total_kg)}</b>
                {p.lote.status === "disponivel" && <span className="ml-1 font-semibold text-musgo">· disponível</span>}
              </span>
            </div>
          ))}
          <div className="flex justify-between border-t border-linha pt-2 text-sm">
            <span>Recicláveis</span>
            <b>{kg(total)}</b>
          </div>
          <div className="flex justify-between text-sm">
            <span>Rejeito (aterro)</span>
            <b>{kg(coleta.rejeito_kg ?? 0)}</b>
          </div>
          <p className="text-xs text-cinza-musgo">
            Registrada em{" "}
            {new Date(coleta.realizada_em!).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" })}. O lote fica
            disponível para a indústria a partir de 100 kg.
          </p>
        </div>
        {voltar}
      </div>
    );
  } else if (coleta.status === "Nao realizada") {
    conteudo = (
      <div className="space-y-4">
        <Alerta tipo="aviso">
          Coleta marcada como não realizada ({coleta.motivo_nao_realizada}). Ela voltou para a agenda da cooperativa.
        </Alerta>
        {voltar}
      </div>
    );
  } else if (coleta.data_agendada !== hoje()) {
    // Pré-condição: coleta agendada para hoje.
    conteudo = <Alerta>Esta coleta não está agendada para hoje.</Alerta>;
  } else {
    conteudo = (
      <FormPesagem
        coletaId={coleta.id}
        descricao={`Nº ${coleta.solicitacao.numero} · ${coleta.solicitacao.gerador.nome}`}
        solicitados={coleta.solicitacao.item_solicitacao.map((i) => ({
          materialId: i.material.id,
          nome: i.material.nome,
          sacos: i.quantidade_sacos,
        }))}
        materiais={lista}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/agente" className="text-sm text-musgo">← Coletas do dia</Link>
        <h1 className="mt-1 text-3xl font-bold">Registrar peso</h1>
        <p className="text-sm text-cinza-musgo">
          Nº {coleta.solicitacao.numero} · {coleta.solicitacao.gerador.nome}
          <br />
          {e.logradouro}, {e.numero} · {TURNO[coleta.solicitacao.turno]}
        </p>
      </div>
      {conteudo}
    </div>
  );
}
