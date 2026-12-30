import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase-server";
import { getAgencySiteBySlug, agencyBasePath } from "@/lib/agency-site";
import { searchProperties } from "@inmo/shared";
import {
  DEFAULT_SETTINGS,
  getSiteSettings,
  SITE_PAGE_SIZE,
} from "@/lib/site-theme";
import { SiteHome } from "@/components/site/SiteHome";

// Portada del sitio de marca blanca: catálogo con buscador y filtros,
// siempre limitado a los inmuebles de esta inmobiliaria.

export default async function AgencyCatalogPage({
  params,
}: {
  params: Promise<{ agencia: string }>;
}) {
  const { agencia } = await params;
  const supabase = getServerSupabase();
  const agency = await getAgencySiteBySlug(supabase, agencia).catch(() => null);
  if (!agency) notFound();

  const host = (await headers()).get("host");
  const base = agencyBasePath(agency, host);

  const [settings, initial] = await Promise.all([
    getSiteSettings(supabase, agency.id).catch(() => DEFAULT_SETTINGS),
    searchProperties(supabase, {
      ownerId: agency.id,
      pageSize: SITE_PAGE_SIZE,
    }),
  ]);

  return (
    <SiteHome
      agency={agency}
      settings={settings}
      base={base}
      initial={initial}
    />
  );
}
