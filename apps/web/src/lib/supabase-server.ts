import { createSupabaseClient } from "@inmo/shared";

// Cliente Supabase para componentes de servidor (solo lectura pública).
export function getServerSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createSupabaseClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// URL base del sitio. Una dirección *.vercel.app nunca es la oficial: si la
// variable de entorno apunta ahí, se ignora para que Google indexe ercada.com.
const envSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
export const SITE_URL =
  envSiteUrl && !envSiteUrl.endsWith(".vercel.app")
    ? envSiteUrl
    : "https://ercada.com";
