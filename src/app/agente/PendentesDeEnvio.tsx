"use client";
// Mostra as pesagens guardadas no aparelho (RN14 simulada) e envia quando o agente pedir.
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { registrarPesagem } from "@/app/acoes";
import { observarPendentes, removerPendente, textoPendentes, type PesagemPendente } from "@/lib/offline";
import { Alerta } from "@/componentes/ui";

export function PendentesDeEnvio() {
  const router = useRouter();
  const [erros, setErros] = useState<string[]>([]);
  const [enviando, iniciar] = useTransition();

  // localStorage só existe no navegador: no servidor a lista é vazia ("[]").
  const texto = useSyncExternalStore(observarPendentes, textoPendentes, () => "[]");
  const pendentes = JSON.parse(texto) as PesagemPendente[];

  if (pendentes.length === 0) return null;

  function enviar() {
    iniciar(async () => {
      const falhas: string[] = [];
      for (const p of pendentes) {
        const { descricao, ...dados } = p;
        const r = await registrarPesagem(dados);
        if (r.ok) removerPendente(p.coletaId);
        else falhas.push(`${descricao}: ${r.erros.join(" ")}`);
        // Coleta que já não está "Agendada" não tem mais o que enviar.
        if (!r.ok && r.erros.some((e) => e.includes("status"))) removerPendente(p.coletaId);
      }
      setErros(falhas);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <Alerta tipo="aviso">
        <p className="font-semibold">{pendentes.length} pesagem(ns) pendente(s) de envio</p>
        <ul className="mt-1 list-disc pl-4">
          {pendentes.map((p) => (
            <li key={p.coletaId}>
              {p.descricao} · registrada às{" "}
              {new Date(p.registradaEm!).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </li>
          ))}
        </ul>
      </Alerta>
      {erros.length > 0 && <Alerta>{erros.join(" ")}</Alerta>}
      <button className="btn-primario w-full" onClick={enviar} disabled={enviando}>
        {enviando ? "Enviando…" : "Conexão voltou: enviar agora"}
      </button>
    </div>
  );
}
