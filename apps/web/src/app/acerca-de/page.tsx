import type { Metadata } from "next";
import Link from "next/link";
import { SITE_URL } from "@/lib/supabase-server";
import { Header } from "@/components/Header";
import { SiteFooter } from "@/components/SiteFooter";
import { Breadcrumbs } from "@/components/Seo";

export const metadata: Metadata = {
  title: "Acerca de Ercada",
  description:
    "Ercada es un portal inmobiliario para buscar y publicar apartamentos, casas y locales en venta y arriendo en Colombia.",
  alternates: { canonical: "/acerca-de" },
  openGraph: { title: "Acerca de Ercada", url: `${SITE_URL}/acerca-de` },
};

const linkClass =
  "font-semibold text-emerald-700 hover:underline dark:text-emerald-400";

export default function AboutPage() {
  return (
    <div className="flex min-h-full flex-col bg-zinc-50 dark:bg-black">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <Breadcrumbs
          items={[
            { name: "Inicio", href: "/" },
            { name: "Acerca de", href: "/acerca-de" },
          ]}
        />
        <h1 className="mt-3 text-3xl font-bold text-zinc-900 dark:text-zinc-50">
          Acerca de Ercada
        </h1>
        <div className="mt-4 flex flex-col gap-4 leading-relaxed text-zinc-600 dark:text-zinc-300">
          <p>
            Ercada es un portal inmobiliario para encontrar apartamentos, casas,
            locales, oficinas y fincas en venta y arriendo en Colombia. Puedes
            buscar por ciudad y por tipo de inmueble, ver los resultados en el{" "}
            <Link href="/mapa" className={linkClass}>
              mapa
            </Link>{" "}
            y contactar a quien publica.
          </p>
          <p>
            Si tienes un inmueble, puedes{" "}
            <Link href="/publicar" className={linkClass}>
              publicarlo en Ercada
            </Link>
            . Las inmobiliarias también tienen su propia página con su catálogo.
          </p>
          <h2 className="mt-4 text-xl font-semibold text-zinc-900 dark:text-zinc-50">
            Quién hizo la plataforma
          </h2>
          <p>
            La plataforma se construyó en Medellín, con{" "}
            <a
              href="https://deconmadigital.com/servicios/diseno-web"
              target="_blank"
              rel="noopener"
              className={linkClass}
            >
              diseño web de Deconma Digital
            </a>
            .
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
