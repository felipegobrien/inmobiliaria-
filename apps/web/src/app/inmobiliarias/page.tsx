import type { Metadata } from "next";
import { getServerSupabase } from "@/lib/supabase-server";
import { Header } from "@/components/Header";
import { AgencySignup } from "@/components/AgencySignup";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Registra tu inmobiliaria gratis",
  description:
    "Publica los inmuebles de tu inmobiliaria en Ercada, con página propia, tu logo y contacto directo con los interesados.",
  alternates: { canonical: "/inmobiliarias" },
};

/** Días de promo vigentes, o 0 si está apagada en el panel de administración. */
async function getPromoDays(): Promise<number> {
  const { data } = await getServerSupabase()
    .from("app_settings")
    .select("key, value")
    .in("key", ["agency_promo_enabled", "agency_promo_days"]);
  const s = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return s.agency_promo_enabled === "true"
    ? Number(s.agency_promo_days) || 0
    : 0;
}

export default async function InmobiliariasPage() {
  const promoDays = await getPromoDays();
  return (
    <div className="min-h-full bg-zinc-50 dark:bg-black">
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <AgencySignup promoDays={promoDays} />
      </main>
    </div>
  );
}
