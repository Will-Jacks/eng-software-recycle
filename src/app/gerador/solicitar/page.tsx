// UC01 – Solicitar coleta. A página (servidor) carrega os dados e confere as
// pré-condições; o formulário interativo fica em FormSolicitacao (cliente).
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  areasAtendidas,
  enderecoDoGerador,
  hoje,
  materiais,
  solicitacoesDoGerador,
  usuarioAtual,
} from "@/lib/dados";
import { estaAberta, estaNaArea, podeAbrirSolicitacao, proximoDiaUtil } from "@/lib/regras";
import { Alerta, PilulaStatus, dataBR } from "@/componentes/ui";
import { FormSolicitacao } from "./FormSolicitacao";

export default async function PaginaSolicitar() {
  const gerador = await usuarioAtual();
  if (!gerador || gerador.perfil !== "gerador") redirect("/");

  const [endereco, areas, lista, solicitacoes] = await Promise.all([
    enderecoDoGerador(gerador.id),
    areasAtendidas(),
    materiais(),
    solicitacoesDoGerador(gerador.id),
  ]);
  const bairrosAtendidos = areas.filter((a) => a.ativa).map((a) => a.bairro).join(", ");
  const abertas = solicitacoes.filter((s) => estaAberta(s.status));

  return (
    <div className="space-y-5">
      <div>
        <Link href="/gerador" className="text-sm text-musgo">← Minhas coletas</Link>
        <h1 className="mt-1 text-3xl font-bold">Solicitar coleta</h1>
      </div>

      {!podeAbrirSolicitacao(solicitacoes.map((s) => s.status)) ? (
        // Fluxo alternativo (5): limite de 2 solicitações abertas (RN04).
        <div className="space-y-3">
          <Alerta>
            Você já tem 2 solicitações abertas. Aguarde a coleta de uma delas para pedir outra.
          </Alerta>
          <ul className="space-y-2">
            {abertas.map((s) => (
              <li key={s.id} className="cartao flex items-center justify-between">
                <span>
                  Nº {s.numero} · {dataBR(s.data_preferida)}
                </span>
                <PilulaStatus status={s.status} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <FormSolicitacao
          materiais={lista}
          endereco={endereco}
          enderecoNaArea={endereco ? estaNaArea(endereco, areas) : false}
          bairrosAtendidos={bairrosAtendidos}
          dataMinima={proximoDiaUtil(hoje())}
          hoje={hoje()}
          areas={areas}
        />
      )}
    </div>
  );
}
