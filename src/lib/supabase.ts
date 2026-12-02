// Cliente do Supabase usado SOMENTE no servidor (Server Components e Server Actions).
// "server-only" faz o build falhar se alguém importar este arquivo num componente
// de navegador, o que vazaria a service role key.
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cliente: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (cliente) return cliente;
  const url = process.env.SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) {
    throw new Error(
      "Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no arquivo .env.local (veja .env.example).",
    );
  }
  cliente = createClient(url, chave, { auth: { persistSession: false } });
  return cliente;
}
