import Link from "next/link";
import { TYPE_LABELS } from "@inmo/shared";
import { TOP_CITIES, TOP_TYPES } from "@/lib/seo-links";
import { ErcadaMark, ErcadaWordmark } from "./Brand";

/**
 * Pie de página global con enlaces internos (SEO).
 * Da a Google rutas rastreables hacia las páginas de aterrizaje
 * por ciudad y por tipo de inmueble.
 */
export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-auto border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Venta por ciudad */}
          <nav aria-label="Venta por ciudad">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Venta por ciudad
            </h2>
            <ul className="flex flex-col gap-1.5 text-sm text-zinc-500">
              {TOP_CITIES.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/venta/${c.slug}`}
                    className="hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    Venta en {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Arriendo por ciudad */}
          <nav aria-label="Arriendo por ciudad">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Arriendo por ciudad
            </h2>
            <ul className="flex flex-col gap-1.5 text-sm text-zinc-500">
              {TOP_CITIES.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/arriendo/${c.slug}`}
                    className="hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    Arriendo en {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Tipos en las dos ciudades principales */}
          <nav aria-label="Inmuebles por tipo">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Por tipo en Bogotá
            </h2>
            <ul className="flex flex-col gap-1.5 text-sm text-zinc-500">
              {TOP_TYPES.map((t) => (
                <li key={t}>
                  <Link
                    href={`/venta/bogota/${t}`}
                    className="hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    {TYPE_LABELS[t]} en venta
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Inmuebles por tipo en Medellín">
            <h2 className="mb-3 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Por tipo en Medellín
            </h2>
            <ul className="flex flex-col gap-1.5 text-sm text-zinc-500">
              {TOP_TYPES.map((t) => (
                <li key={t}>
                  <Link
                    href={`/arriendo/medellin/${t}`}
                    className="hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    {TYPE_LABELS[t]} en arriendo
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-zinc-100 pt-6 text-sm text-zinc-500 dark:border-zinc-800/60 sm:flex-row">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              href="/"
              aria-label="Ercada — inicio"
              className="flex items-center gap-2 text-emerald-700"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700">
                <ErcadaMark className="h-6 w-6" />
              </span>
              <ErcadaWordmark className="h-5 w-auto" />
            </Link>
            <Link
              href="/blog"
              className="font-medium hover:text-emerald-700 dark:hover:text-emerald-400"
            >
              Blog
            </Link>
            <Link
              href="/inmobiliarias"
              className="font-medium hover:text-emerald-700 dark:hover:text-emerald-400"
            >
              Inmobiliarias
            </Link>
            <Link
              href="/acerca-de"
              className="font-medium hover:text-emerald-700 dark:hover:text-emerald-400"
            >
              Acerca de
            </Link>
          </div>
          <span>
            Diseñado y desarrollado por{" "}
            <a
              href="https://deconmadigital.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Deconma
            </a>{" "}
            · {year}
          </span>
        </div>
      </div>
    </footer>
  );
}
