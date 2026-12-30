import { NextRequest, NextResponse } from "next/server";
import { agencyHost, slugFromHost } from "@/lib/agency-host";

// Dominios propios de inmobiliarias (marca blanca):
// si la petición llega por un dominio que no es el principal, se busca a qué
// inmobiliaria pertenece (profiles.agency_domain) y todo el sitio se
// reescribe a /sitio/<slug>/... — así en su dominio solo existe su catálogo.

function mainHosts(): Set<string> {
  const hosts = new Set(["localhost", "127.0.0.1", "ercada.com"]);
  try {
    const url = process.env.NEXT_PUBLIC_SITE_URL;
    if (url) hosts.add(new URL(url).hostname.toLowerCase());
  } catch {
    /* URL inválida en el env: se ignora */
  }
  if (process.env.VERCEL_URL) hosts.add(process.env.VERCEL_URL.toLowerCase());
  return hosts;
}

async function agencySlugForDomain(host: string): Promise<string | null> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !key) return null;
  try {
    const res = await fetch(
      `${base}/rest/v1/profiles?select=agency_slug&agency_domain=ilike.${encodeURIComponent(host)}&limit=1`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        // Cachea el mapeo dominio→slug 1 minuto para no consultar en cada página.
        next: { revalidate: 60 },
      },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { agency_slug: string | null }[];
    return rows[0]?.agency_slug ?? null;
  } catch {
    return null;
  }
}

// Copia del sitio en Vercel: se redirige a ercada.com para no duplicar contenido.
const OLD_HOST = "inmobiliaria-web-blush.vercel.app";

const notReady = () =>
  new NextResponse(
    `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Página en activación</title><body style="font-family:system-ui,sans-serif;text-align:center;padding:20vh 24px;color:#18181b"><h1 style="font-size:24px">Esta página se está activando</h1><p>Vuelve a abrirla en unos minutos.</p>`,
    {
      status: 503,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "retry-after": "300",
      },
    },
  );

export default async function proxy(request: NextRequest) {
  const host = request.nextUrl.hostname.toLowerCase();
  // /restablecer se queda: la app móvil envía ahí los correos de contraseña.
  const hostHeader = request.headers.get("host")?.toLowerCase();
  if (hostHeader === OLD_HOST && request.nextUrl.pathname !== "/restablecer") {
    const { pathname, search } = request.nextUrl;
    return NextResponse.redirect(`https://ercada.com${pathname}${search}`, 308);
  }
  // Enlaces anteriores (ercada.com/sitio/<slug>) → su subdominio, si está activo.
  const old = request.nextUrl.pathname.match(/^\/sitio\/([^/]+)(\/.*)?$/);
  const target = hostHeader === "ercada.com" && old ? agencyHost(old[1]) : null;
  if (old && target) {
    return NextResponse.redirect(
      `https://${target}${old[2] ?? "/"}${request.nextUrl.search}`,
      307,
    );
  }
  const subdomain = hostHeader ? slugFromHost(hostHeader) : null;
  if (!subdomain && (mainHosts().has(host) || host.endsWith(".vercel.app"))) {
    return NextResponse.next();
  }

  const slug = subdomain ?? (await agencySlugForDomain(host));
  if (!slug) {
    // Dominio que ya apunta aquí pero aún no se activa: no mostrar el portal.
    return process.env.VERCEL_ENV === "production"
      ? notReady()
      : NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  // Ya apunta al sitio de la inmobiliaria: no reescribir de nuevo.
  if (pathname.startsWith("/sitio/")) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = `/sitio/${slug}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Todo menos archivos estáticos e internos de Next.
  matcher: ["/((?!_next/|api/|favicon\\.ico|robots\\.txt|sitemap\\.xml|.*\\.).*)"],
};
