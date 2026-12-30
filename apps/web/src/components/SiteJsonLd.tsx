import { SITE_URL } from "@/lib/supabase-server";

// Datos de Ercada (schema.org) para Google. Van en la portada y no en el layout
// para que no salgan en los sitios de las inmobiliarias.
const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Ercada",
  url: SITE_URL,
  logo: `${SITE_URL}/logo.png`,
};

const siteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Ercada",
  url: SITE_URL,
  inLanguage: "es-CO",
  potentialAction: {
    "@type": "SearchAction",
    target: {
      "@type": "EntryPoint",
      urlTemplate: `${SITE_URL}/venta/{search_term_string}`,
    },
    "query-input": "required name=search_term_string",
  },
};

export function SiteJsonLd() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
      />
    </>
  );
}
