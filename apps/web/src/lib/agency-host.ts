// Subdominio automático de cada inmobiliaria: <slug>.ercada.com.
// Un registro comodín (*.ercada.com) los atiende todos; no hay que crearlos.

const ROOT = "ercada.com";

/** Se activa cuando *.ercada.com ya responde en Vercel. */
export const AGENCY_SUBDOMAINS = true;

// Nombres que son del portal o del correo, nunca de una inmobiliaria.
const RESERVED = new Set([
  "www", "correo", "mail", "email", "webmail", "smtp", "imap", "pop", "ftp",
  "autoconfig", "autodiscover", "api", "app", "admin", "blog", "ayuda",
  "soporte", "pagos", "send", "dev", "staging", "test",
]);

const usable = (slug: string) =>
  /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(slug) && !RESERVED.has(slug);

/** "propierty" → "propierty.ercada.com", o null si no puede tener subdominio. */
export function agencyHost(slug: string): string | null {
  return AGENCY_SUBDOMAINS && usable(slug) ? `${slug}.${ROOT}` : null;
}

/** "propierty.ercada.com" → "propierty", o null si no es de una inmobiliaria. */
export function slugFromHost(host: string): string | null {
  const h = host.split(":")[0].toLowerCase();
  if (!h.endsWith(`.${ROOT}`)) return null;
  const slug = h.slice(0, -ROOT.length - 1);
  return usable(slug) ? slug : null;
}
