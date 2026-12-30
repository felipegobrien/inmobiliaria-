import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getServerSupabase, SITE_URL } from "@/lib/supabase-server";
import {
  getAgencySiteBySlug,
  agencyBasePath,
  agencySiteUrl,
} from "@/lib/agency-site";
import { DEFAULT_SETTINGS, getSiteSettings } from "@/lib/site-theme";
import { SiteFrame } from "@/components/site/SiteFrame";

// Sitio de marca blanca de una inmobiliaria: solo su catálogo, su logo y su
// contacto. De Ercada solo aparece la firma del pie.

export async function generateMetadata({
  params,
}: {
  params: Promise<{ agencia: string }>;
}): Promise<Metadata> {
  const { agencia } = await params;
  const supabase = getServerSupabase();
  const a = await getAgencySiteBySlug(supabase, agencia).catch(() => null);
  if (!a) return { title: { absolute: "Página no encontrada" } };
  const s = await getSiteSettings(supabase, a.id).catch(() => DEFAULT_SETTINGS);
  const image = s.cover_url ?? a.avatar_url;
  return {
    title: {
      absolute: `${a.name} — Inmuebles en venta y arriendo`,
      template: `%s | ${a.name}`,
    },
    description: s.intro || `Catálogo de inmuebles de ${a.name}.`,
    // Marca blanca: nunca el ícono de Ercada.
    icons: { icon: a.avatar_url || "data:," },
    applicationName: a.name,
    openGraph: {
      type: "website",
      siteName: a.name,
      locale: "es_CO",
      url: agencySiteUrl(a, SITE_URL),
      images: image ? [{ url: image }] : [],
    },
  };
}

export default async function AgencySiteLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ agencia: string }>;
}) {
  const { agencia } = await params;
  const supabase = getServerSupabase();
  const agency = await getAgencySiteBySlug(supabase, agencia).catch(() => null);
  if (!agency) notFound();
  const settings = await getSiteSettings(supabase, agency.id).catch(
    () => DEFAULT_SETTINGS,
  );

  const host = (await headers()).get("host");
  const base = agencyBasePath(agency, host);

  return (
    <SiteFrame agency={agency} settings={settings} base={base}>
      {children}
    </SiteFrame>
  );
}
