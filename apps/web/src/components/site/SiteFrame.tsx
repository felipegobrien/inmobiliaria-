import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { agencyContactNumber, type AgencySite } from "@/lib/agency-site";
import { themeOf, type SiteSettings } from "@/lib/site-theme";
import { siteFonts } from "./fonts";
import "./site.css";

/** Marco de la página de una inmobiliaria: tema, encabezado y pie. */
export function SiteFrame({
  agency,
  settings,
  base,
  children,
}: {
  agency: AgencySite;
  settings: SiteSettings;
  /** Prefijo de los enlaces internos ("" en su propio dominio). */
  base: string;
  children: ReactNode;
}) {
  const contact = agencyContactNumber(agency);
  const wpp = contact?.replace(/\D/g, "").replace(/^57(?=\d{10}$)/, "");
  const home = base || "/";
  const about = settings.show_about && (settings.about ?? agency.bio);

  return (
    <div
      className={`site ${siteFonts}`}
      data-site={settings.theme}
      style={{ "--c": settings.color ?? themeOf(settings.theme).color } as CSSProperties}
    >
      <header className="s-head">
        <div className="s-w">
          <Link href={home} className="s-brand">
            {agency.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={agency.avatar_url} alt="" className="s-logo" />
            ) : (
              <span className="s-mark" aria-hidden="true">
                {initials(agency.name)}
              </span>
            )}
            <span className="s-name">{agency.name}</span>
          </Link>
          <nav aria-label="Secciones">
            <a href={`${home}#inmuebles`}>Inmuebles</a>
            {about && <a href={`${home}#nosotros`}>Nosotros</a>}
            <a href="#contacto">Contacto</a>
          </nav>
          {settings.show_whatsapp && wpp && (
            <a
              href={`https://wa.me/57${wpp}?text=${encodeURIComponent(
                "Hola, los contacto desde su página de inmuebles.",
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="s-btn"
            >
              WhatsApp
            </a>
          )}
        </div>
      </header>

      <div className="s-body">{children}</div>

      <footer className="s-foot" id="contacto">
        <div className="s-w">
          <address>
            <b>{agency.name}</b>
            {agency.city && <span>{agency.city}</span>}
            {contact && <a href={`tel:+57${wpp}`}>Tel. {contact}</a>}
          </address>
          <p>
            Hecho con <a href="https://ercada.com">Ercada</a>
          </p>
        </div>
      </footer>
    </div>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
