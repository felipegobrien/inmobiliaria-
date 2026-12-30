"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  formatPrice,
  propertySlug,
  searchProperties,
  TYPE_LABELS,
  type OperationType,
  type PropertyFilters,
  type PropertyType,
  type PropertyWithImages,
} from "@inmo/shared";
import { supabase } from "@/lib/supabase";
import type { AgencySite } from "@/lib/agency-site";
import {
  DEFAULT_TITLE,
  SITE_PAGE_SIZE,
  defaultIntro,
  themeOf,
  type SiteSettings,
} from "@/lib/site-theme";
import { Filters } from "@/components/Filters";



export type Listings = { data: PropertyWithImages[]; count: number };

const coverOf = (p?: PropertyWithImages) =>
  p?.property_images?.find((i) => i.is_cover)?.url ??
  p?.property_images?.[0]?.url;

/** Portada de la página de una inmobiliaria: siempre limitada a SUS inmuebles. */
export function SiteHome({
  agency,
  settings,
  base,
  initial,
}: {
  agency: AgencySite;
  settings: SiteSettings;
  base: string;
  initial: Listings;
}) {
  const [filters, setFilters] = useState<PropertyFilters>({});
  const [list, setList] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef(0);

  const load = async (f: PropertyFilters, page: number) => {
    const turn = ++last.current;
    setLoading(true);
    try {
      const r = await searchProperties(supabase, {
        ...f,
        ownerId: agency.id,
        page,
        pageSize: SITE_PAGE_SIZE,
      });
      if (turn !== last.current) return;
      setList((l) => ({
        count: r.count,
        data: page ? [...l.data, ...r.data] : r.data,
      }));
      setFailed(false);
    } catch {
      if (turn === last.current) setFailed(true);
    } finally {
      if (turn === last.current) setLoading(false);
    }
  };

  const change = (f: PropertyFilters) => {
    setFilters(f);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void load(f, 0), 300);
  };
  const set = (patch: Partial<PropertyFilters>) =>
    change({ ...filters, ...patch });

  const { theme } = settings;
  const title = settings.title || DEFAULT_TITLE;
  const intro = settings.intro || defaultIntro(agency.city);
  const about = settings.show_about && (settings.about ?? agency.bio);
  // Sin foto propia, la portada usa la del primer inmueble.
  const cover =
    themeOf(theme).cover &&
    (settings.cover_url ?? coverOf(initial.data[0]));

  const side = theme === "catalogo";
  const search = settings.show_search && (
    <form
      className="s-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        clearTimeout(timer.current);
        void load(filters, 0);
        document
          .getElementById("inmuebles")
          ?.scrollIntoView({ behavior: "smooth" });
      }}
    >
      {(["venta", "arriendo"] as OperationType[]).map((op) => (
        <button
          key={op}
          type="button"
          className="s-op"
          aria-pressed={filters.operation === op}
          onClick={() =>
            set({ operation: filters.operation === op ? undefined : op })
          }
        >
          {op === "venta" ? "Venta" : "Arriendo"}
        </button>
      ))}
      <input
        type="search"
        aria-label="Barrio, ciudad o palabra clave"
        placeholder="Barrio o ciudad"
        value={filters.search ?? ""}
        onChange={(e) => set({ search: e.target.value || undefined })}
      />
      {side && (
        <>
          <label>
            Tipo
            <select
              value={filters.type ?? ""}
              onChange={(e) =>
                set({ type: (e.target.value || undefined) as PropertyType })
              }
            >
              <option value="">Todos</option>
              {Object.entries(TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Precio máximo
            <input
              type="number"
              min={0}
              placeholder="Sin límite"
              value={filters.maxPrice ?? ""}
              onChange={(e) =>
                set({
                  maxPrice: e.target.value ? Number(e.target.value) : undefined,
                })
              }
            />
          </label>
        </>
      )}
      <button type="submit" className="s-btn">
        Buscar
      </button>
    </form>
  );

  const filtered = Object.values(filters).some((v) => v != null);

  return (
    <main className="s-home">
      <section className={`s-hero${cover ? "" : " s-plain"}`}>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="s-cover" />
        )}
        <div className="s-w">
          <div className="s-intro">
            <h1>{title}</h1>
            <p>{intro}</p>
            {theme !== "vibrante" && !side && search}
          </div>
          {theme !== "portada" && cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="s-side" />
          )}
        </div>
      </section>
      {theme === "vibrante" && search && (
        <div className="s-band">
          <div className="s-w">{search}</div>
        </div>
      )}

      <section
        className={`s-w s-results${side && search ? " s-split" : ""}`}
        id="inmuebles"
      >
        {side && search}
        <div>
          <div className="s-bar">
            <h2>Nuestros inmuebles</h2>
            <span aria-live="polite">
              {loading
                ? "Buscando…"
                : `${list.count} disponible${list.count === 1 ? "" : "s"}`}
            </span>
            {settings.show_search && (
              <button
                type="button"
                className="s-link"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((v) => !v)}
              >
                {showFilters ? "Ocultar filtros" : "Más filtros"}
              </button>
            )}
          </div>
          {showFilters && (
            <div className="s-filters">
              <Filters filters={filters} onChange={change} />
            </div>
          )}

          {failed ? (
            <p className="s-empty" role="alert">
              No pudimos cargar los inmuebles. Revisa tu conexión e inténtalo de
              nuevo.
            </p>
          ) : list.data.length === 0 ? (
            <p className="s-empty">
              {filtered
                ? "No encontramos inmuebles. Prueba quitando algún filtro."
                : "Pronto publicaremos nuestros inmuebles."}
            </p>
          ) : (
            <div className="s-list" aria-busy={loading}>
              {list.data.map((p) => (
                <Card key={p.id} p={p} base={base} />
              ))}
            </div>
          )}
          {!failed && list.data.length < list.count && (
            <button
              type="button"
              className="s-btn s-next"
              disabled={loading}
              onClick={() =>
                void load(
                  filters,
                  Math.floor(list.data.length / SITE_PAGE_SIZE),
                )
              }
            >
              {loading ? "Cargando…" : "Ver más inmuebles"}
            </button>
          )}
        </div>
      </section>

      {about && (
        <section className="s-w s-about" id="nosotros">
          <h2>Nosotros</h2>
          <p>{about}</p>
        </section>
      )}
    </main>
  );
}

function Card({ p, base }: { p: PropertyWithImages; base: string }) {
  const photo = coverOf(p);
  const specs = [
    p.bedrooms > 0 && `${p.bedrooms} hab`,
    p.bathrooms > 0 && `${p.bathrooms} baño${p.bathrooms === 1 ? "" : "s"}`,
    p.area_m2 != null && `${p.area_m2} m²`,
  ].filter(Boolean);
  return (
    <Link href={`${base}/inmueble/${propertySlug(p)}`} className="s-card">
      <span className="s-photo">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" />
        ) : (
          <span>Sin foto</span>
        )}
      </span>
      <span className="s-text">
        <span className="s-price">
          {formatPrice(p.price)}
          {p.operation !== "venta" && <small> / mes</small>}
        </span>
        <h3>{p.title}</h3>
        <span className="s-place">
          {[p.neighborhood, p.city].filter(Boolean).join(", ")}
        </span>
        <span className="s-specs">{specs.join(" · ")}</span>
        <span className="s-more">Ver el inmueble</span>
      </span>
    </Link>
  );
}
