"use client";
// Substitui o login no protótipo (RNF01 fica fora): escolhe com qual participante navegar.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { selecionarUsuario } from "@/app/acoes";

const ROTULO_PERFIL: Record<string, string> = {
  gerador: "Gerador",
  cooperativa: "Cooperativa",
  agente: "Agente de coleta",
};

export function SeletorUsuario({
  usuarioId,
  opcoes,
}: {
  usuarioId: string;
  opcoes: { id: string; nome: string; perfil: string }[];
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const perfis = [...new Set(opcoes.map((o) => o.perfil))];

  return (
    <select
      aria-label="Entrar como"
      className="campo min-h-10 text-sm"
      value={usuarioId}
      disabled={pendente}
      onChange={(e) => {
        const id = e.target.value;
        const perfil = opcoes.find((o) => o.id === id)?.perfil;
        iniciar(async () => {
          await selecionarUsuario(id);
          router.push(perfil ? `/${perfil}` : "/");
        });
      }}
    >
      <option value="">Entrar como…</option>
      {perfis.map((perfil) => (
        <optgroup key={perfil} label={ROTULO_PERFIL[perfil] ?? perfil}>
          {opcoes
            .filter((o) => o.perfil === perfil)
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.nome}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}
