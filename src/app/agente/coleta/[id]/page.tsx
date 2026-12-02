// UC05 – Registrar pesagem. Confere as pré-condições no servidor e entrega o
// formulário interativo (FormPesagem) com os materiais solicitados.
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { coletaPorId, hoje, materiais, usuarioAtual } from "@/lib/dados";
import { Alerta, TURNO } from "@/componentes/ui";
import { FormPesagem } from "./FormPesagem";

export default async function PaginaPesagem({ params }: PageProps<"/agente/coleta/[id]">) {
  const { id } = await params;
  const agente = await usuarioAtual();
  if (!agente || agente.perfil !== "agente") redirect("/");
  const [coleta, lista] = await Promise.all([coletaPorId(id), materiais()]);
  if (!coleta || coleta.agente_id !== agente.id) notFound();

  const e = coleta.solicitacao.endereco;
  // Pré-condição: coleta Agendada, do agente, com data de hoje.
  const problema =
    coleta.status !== "Agendada"
      ? `Esta coleta já está com status "${coleta.status === "Nao realizada" ? "Não realizada" : coleta.status}".`
      : coleta.data_agendada !== hoje()
        ? "Esta coleta não está agendada para hoje."
        : null;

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
      {problema ? (
        <Alerta>{problema}</Alerta>
      ) : (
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
      )}
    </div>
  );
}
