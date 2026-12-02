// T1 – Minhas coletas (Gerador): botão do UC01 + lista simples das solicitações.
import Link from "next/link";
import { redirect } from "next/navigation";
import { solicitacoesDoGerador, usuarioAtual } from "@/lib/dados";
import { Alerta, PilulaMaterial, PilulaStatus, TURNO, dataBR } from "@/componentes/ui";

export default async function PaginaGerador({ searchParams }: PageProps<"/gerador">) {
  const { nova, gv } = await searchParams;
  const gerador = await usuarioAtual();
  if (!gerador || gerador.perfil !== "gerador") redirect("/");
  const solicitacoes = await solicitacoesDoGerador(gerador.id);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-cinza-musgo">{gerador.nome}</p>
        <h1 className="text-3xl font-bold">Minhas coletas</h1>
      </div>

      {nova && (
        // UC01 passo 7: número da solicitação gerada.
        <div className="cartao space-y-2 border-musgo text-center">
          <p className="text-sm text-cinza-musgo">Solicitação registrada</p>
          <p className="font-titulo text-5xl font-bold text-musgo">nº {nova}</p>
          <p className="text-sm">Status: Solicitada. A cooperativa vai agendar a coleta.</p>
          {gv && <Alerta tipo="aviso">Grande volume: a cooperativa vai confirmar a viabilidade.</Alerta>}
        </div>
      )}

      <Link href="/gerador/solicitar" className="btn-primario w-full">
        Solicitar coleta →
      </Link>

      {solicitacoes.length === 0 ? (
        <p className="text-sm text-cinza-musgo">Você ainda não fez nenhuma solicitação.</p>
      ) : (
        <ul className="space-y-3">
          {solicitacoes.map((s) => (
            <li key={s.id} className="cartao space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-titulo text-lg font-semibold">Solicitação nº {s.numero}</p>
                  <p className="text-sm text-cinza-musgo">
                    {s.coleta && s.status === "Agendada"
                      ? `Agendada para ${dataBR(s.coleta.data_agendada)} · agente ${s.coleta.agente.apelido ?? s.coleta.agente.nome}`
                      : `Preferência: ${dataBR(s.data_preferida)} · ${TURNO[s.turno]}`}
                  </p>
                </div>
                <PilulaStatus status={s.status} />
              </div>
              <div className="flex flex-wrap gap-2">
                {s.item_solicitacao.map((i) => (
                  <PilulaMaterial key={i.material.id} nome={i.material.nome} extra={`${i.quantidade_sacos} saco(s)`} />
                ))}
              </div>
              {s.grande_volume && (
                <p className="text-xs font-semibold text-aviso">Grande volume: a cooperativa vai confirmar a viabilidade.</p>
              )}
              {s.coleta?.status === "Nao realizada" && (
                <p className="text-xs text-erro">
                  Última tentativa não realizada: {s.coleta.motivo_nao_realizada}. A cooperativa vai reagendar.
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
