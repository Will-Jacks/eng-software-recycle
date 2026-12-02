import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/dados";
import { BotaoReiniciar } from "@/componentes/BotaoReiniciar";

export default async function Inicio() {
  const usuario = await usuarioAtual();
  if (usuario) redirect(`/${usuario.perfil}`);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Ciclo</h1>
        <p className="mt-1 text-cinza-musgo">
          Coleta de recicláveis secos em Lagoa Nova, Natal/RN. Protótipo dos casos de uso de maior prioridade.
        </p>
      </div>

      <div className="cartao space-y-3">
        <h2 className="text-lg font-semibold">Como demonstrar</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          <li>
            Em <b>Entrar como</b>, escolha um <b>Gerador</b> e faça uma solicitação (UC01 – Solicitar coleta).
          </li>
          <li>
            Troque para a <b>Cooperativa</b> e agende a solicitação para um agente e uma data.
          </li>
          <li>
            Troque para o agente <b>José Ferreira (Zé)</b>: já existe uma coleta agendada para hoje. Registre a
            pesagem (UC05 – Registrar pesagem).
          </li>
        </ol>
        <p className="text-xs text-cinza-musgo">
          O login foi substituído por este seletor. A “Padaria Ponta Negra” está fora da área atendida, para mostrar a
          regra RN01.
        </p>
      </div>

      <BotaoReiniciar />
    </div>
  );
}
