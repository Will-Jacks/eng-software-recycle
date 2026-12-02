import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { participantesParaSeletor, usuarioAtual } from "@/lib/dados";
import { SeletorUsuario } from "@/componentes/SeletorUsuario";

const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Ciclo – coleta de recicláveis",
  description: "Protótipo do Ciclo: solicitar coleta (UC01) e registrar pesagem (UC05).",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Se o banco ainda não foi configurado, mostra a página mesmo assim, com o aviso.
  let participantes: Awaited<ReturnType<typeof participantesParaSeletor>> = [];
  let usuario = null;
  let erroBanco: string | null = null;
  try {
    [participantes, usuario] = await Promise.all([participantesParaSeletor(), usuarioAtual()]);
  } catch (e) {
    erroBanco = e instanceof Error ? e.message : String(e);
  }

  return (
    <html lang="pt-BR" className={`${bricolage.variable} ${figtree.variable} antialiased`}>
      <body className="min-h-dvh">
        <header className="sticky top-0 z-10 border-b border-linha bg-papel/95 backdrop-blur">
          <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2">
            <Link href="/" className="flex items-center gap-2 font-titulo text-lg font-bold text-musgo">
              <Logo /> Ciclo
            </Link>
            <div className="ml-auto w-56">
              <SeletorUsuario
                usuarioId={usuario?.id ?? ""}
                opcoes={participantes.map((p) => ({ id: p.id, nome: p.apelido ? `${p.nome} (${p.apelido})` : p.nome, perfil: p.perfil }))}
              />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-xl px-4 pb-16 pt-5">
          {erroBanco ? (
            <div className="cartao border-erro bg-erro-claro text-erro">
              <h2 className="font-semibold">Não foi possível acessar o banco</h2>
              <p className="mt-1 text-sm">{erroBanco}</p>
            </div>
          ) : (
            children
          )}
        </main>
      </body>
    </html>
  );
}

function Logo() {
  // Duas setas fechando um círculo: "o ciclo fechado" do guia de design.
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M20 12a8 8 0 0 1-13.7 5.6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4 12a8 8 0 0 1 13.7-5.6" stroke="#5fa777" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M18 3v4h-4M6 21v-4h4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
