// Agendamento mínimo (parte do UC03), só para ligar o UC01 ao UC05:
// a cooperativa escolhe agente e data, e a solicitação vira coleta "Agendada".
import { redirect } from "next/navigation";
import { agentesDaCooperativa, hoje, solicitacoesAgendadas, solicitacoesPendentes, usuarioAtual } from "@/lib/dados";
import { agendarColeta } from "@/app/acoes";
import { PilulaMaterial, PilulaStatus, TURNO, dataBR } from "@/componentes/ui";

export default async function PaginaCooperativa() {
  const coop = await usuarioAtual();
  if (!coop || coop.perfil !== "cooperativa") redirect("/");
  const [pendentes, agendadas, agentes] = await Promise.all([
    solicitacoesPendentes(),
    solicitacoesAgendadas(),
    agentesDaCooperativa(coop.id),
  ]);
  const dataHoje = hoje();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-cinza-musgo">{coop.nome}</p>
        <h1 className="text-3xl font-bold">Agenda de solicitações</h1>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Aguardando agendamento ({pendentes.length})</h2>
        {pendentes.length === 0 && <p className="text-sm text-cinza-musgo">Nenhuma solicitação pendente.</p>}
        {pendentes.map((s) => (
          <form key={s.id} action={agendarColeta} className="cartao space-y-3">
            <input type="hidden" name="solicitacaoId" value={s.id} />
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-titulo text-lg font-semibold">Nº {s.numero} · {s.gerador.nome}</p>
                <p className="text-sm text-cinza-musgo">
                  {s.endereco.logradouro}, {s.endereco.numero} · prefere {dataBR(s.data_preferida)}, {TURNO[s.turno]}
                </p>
              </div>
              {s.grande_volume && <span className="text-xs font-semibold text-aviso">Grande volume</span>}
            </div>
            <div className="flex flex-wrap gap-2">
              {s.item_solicitacao.map((i) => (
                <PilulaMaterial key={i.material.id} nome={i.material.nome} extra={`${i.quantidade_sacos} saco(s)`} />
              ))}
            </div>
            {s.coleta?.status === "Nao realizada" && (
              <p className="text-xs text-erro">Voltou do agente: {s.coleta.motivo_nao_realizada}</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label>
                <span className="rotulo">Agente</span>
                <select name="agenteId" className="campo" required defaultValue="">
                  <option value="" disabled>Escolha…</option>
                  {agentes.map((a) => (
                    <option key={a.id} value={a.id}>{a.apelido ?? a.nome}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="rotulo">Data</span>
                {/* Padrão = hoje, para dar para demonstrar o UC05 em seguida. */}
                <input type="date" name="data" className="campo" min={dataHoje} defaultValue={dataHoje} required />
              </label>
            </div>
            <button className="btn-primario w-full">Agendar coleta</button>
          </form>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Agendadas ({agendadas.length})</h2>
        {agendadas.map((s) => (
          <div key={s.id} className="cartao flex items-center justify-between gap-2 text-sm">
            <span>
              Nº {s.numero} · {s.gerador.nome}
              <br />
              <span className="text-cinza-musgo">
                {s.coleta && `${dataBR(s.coleta.data_agendada)} · ${s.coleta.agente.apelido ?? s.coleta.agente.nome}`}
              </span>
            </span>
            <PilulaStatus status={s.status} />
          </div>
        ))}
      </section>
    </div>
  );
}
