// T2 – Rota do dia (UC04 mínimo): lista que leva ao UC05.
import Link from "next/link";
import { redirect } from "next/navigation";
import { coletasDoDia, hoje, usuarioAtual } from "@/lib/dados";
import { PilulaMaterial, PilulaStatus, TURNO, dataBR, kg } from "@/componentes/ui";
import { PendentesDeEnvio } from "./PendentesDeEnvio";

export default async function PaginaAgente() {
  const agente = await usuarioAtual();
  if (!agente || agente.perfil !== "agente") redirect("/");
  const coletas = await coletasDoDia(agente.id);
  const concluidas = coletas.filter((c) => c.status !== "Agendada").length;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-cinza-musgo">{agente.nome} · {dataBR(hoje())}</p>
        <h1 className="text-3xl font-bold">Hoje · {coletas.length} coleta(s)</h1>
        <p className="text-sm text-cinza-musgo">{concluidas} de {coletas.length} concluída(s)</p>
      </div>

      <PendentesDeEnvio />

      {coletas.length === 0 && (
        <p className="text-sm text-cinza-musgo">Nenhuma coleta agendada para você hoje.</p>
      )}

      <ul className="space-y-3">
        {coletas.map((c) => {
          const e = c.solicitacao.endereco;
          const pesado = c.pesagem.reduce((s, p) => s + Number(p.peso_kg), 0);
          return (
            <li key={c.id} className="cartao space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-titulo text-lg font-semibold">{e.logradouro}, {e.numero}</p>
                  <p className="text-sm text-cinza-musgo">
                    {c.solicitacao.gerador.nome} · {TURNO[c.solicitacao.turno]}
                  </p>
                </div>
                <PilulaStatus status={c.status} />
              </div>
              <div className="flex flex-wrap gap-2">
                {c.solicitacao.item_solicitacao.map((i) => (
                  <PilulaMaterial key={i.material.id} nome={i.material.nome} extra={`${i.quantidade_sacos} saco(s)`} />
                ))}
              </div>
              {c.status === "Agendada" ? (
                <Link href={`/agente/coleta/${c.id}`} className="btn-suave w-full">
                  ⚖ Registrar peso
                </Link>
              ) : c.status === "Realizada" ? (
                <p className="rounded-controle bg-folha-clara p-3 text-sm font-semibold text-musgo">
                  ✓ Pesagem salva · {kg(pesado)} + rejeito {kg(Number(c.rejeito_kg ?? 0))}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
