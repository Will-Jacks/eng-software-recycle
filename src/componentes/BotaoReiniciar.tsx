"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { reiniciarDemonstracao } from "@/app/acoes";

export function BotaoReiniciar() {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return (
    <button
      className="btn-secundario w-full"
      disabled={pendente}
      onClick={() => {
        if (!confirm("Apagar tudo e recriar os dados de demonstração com a data de hoje?")) return;
        iniciar(async () => {
          await reiniciarDemonstracao();
          router.push("/");
        });
      }}
    >
      {pendente ? "Reiniciando…" : "Reiniciar dados de demonstração"}
    </button>
  );
}
