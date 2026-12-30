import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getAmenities,
  propertyPath,
  formatPrice,
  OPERATION_LABELS,
  TYPE_LABELS,
  AMENITY_CATEGORY_LABELS,
  type Amenity,
  type AmenityCategory,
  type PropertyWithImages,
} from "@inmo/shared";
import { getServerSupabase, SITE_URL } from "@/lib/supabase-server";
import { getPropertyBySlug } from "@/lib/listings";
import { Header } from "@/components/Header";
import { Gallery } from "@/components/Gallery";
import { FavoriteButton } from "@/components/FavoriteButton";
import { OwnerActions } from "@/components/OwnerActions";
import { ContactPanel } from "@/components/ContactPanel";
import { ReportButton } from "@/components/ReportButton";
import { ShareButton } from "@/components/ShareButton";
import PropertyMapClient from "@/components/PropertyMapClient";

export const revalidate = 60; // re-genera cada minuto

// Extrae lat/lng del campo `location` (GeoJSON Point: coordinates = [lng, lat]).
function getLatLng(
  loc: unknown,
): { lat: number; lng: number } | null {
  if (loc && typeof loc === "object" && "coordinates" in loc) {
    const c = (loc as { coordinates?: unknown }).coordinates;
    if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") {
      return { lat: c[1], lng: c[0] };
    }
  }
  // PostGIS entrega el punto como EWKB en hexadecimal (0101000020E6100000…).
  if (typeof loc === "string" && /^01010000[02]0([0-9a-f]{2})+$/i.test(loc)) {
    const buf = Buffer.from(loc, "hex");
    const at = buf[4] === 0x20 ? 9 : 5; // con o sin SRID
    if (buf.length === at + 16) {
      return { lng: buf.readDoubleLE(at), lat: buf.readDoubleLE(at + 8) };
    }
  }
  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const supabase = getServerSupabase();
  const p = await getPropertyBySlug(supabase, slug).catch(() => null);
  if (!p) return { title: "Inmueble no encontrado" };

  const op =
    p.operation === "arriendo" ? "en arriendo" : "en venta";
  const ubic = [p.neighborhood, p.city].filter(Boolean).join(", ");
  const title = `${TYPE_LABELS[p.type]} ${op} en ${p.city} · ${formatPrice(p.price)}`;
  const description =
    p.description?.slice(0, 155) ||
    `${TYPE_LABELS[p.type]} ${op} en ${ubic}. ${p.bedrooms} habitaciones, ${p.bathrooms} baños${p.area_m2 ? `, ${p.area_m2} m²` : ""}.`;
  const cover =
    p.property_images?.find((i) => i.is_cover)?.url ??
    p.property_images?.[0]?.url;
  const path = propertyPath(p);

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${path}`,
      type: "website",
      images: cover ? [{ url: cover }] : undefined,
    },
  };
}

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = getServerSupabase();
  const [property, amenities] = await Promise.all([
    getPropertyBySlug(supabase, slug).catch(() => null),
    getAmenities(supabase).catch(() => [] as Amenity[]),
  ]);

  if (!property) notFound();

  const owner = property.owner;
  const wppNumber = owner?.whatsapp ?? owner?.phone;
  const path = propertyPath(property);
  const cover =
    property.property_images?.find((i) => i.is_cover)?.url ??
    property.property_images?.[0]?.url;
  const coords = getLatLng(property.location);
  const fullAddress = [
    property.address,
    property.neighborhood,
    property.city,
    property.department,
  ]
    .filter(Boolean)
    .join(", ");

  // Datos estructurados para Google
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: property.title,
    description: property.description ?? undefined,
    url: `${SITE_URL}${path}`,
    image: cover ? [cover] : undefined,
    datePosted: property.published_at ?? undefined,
    address: {
      "@type": "PostalAddress",
      addressLocality: property.city,
      addressRegion: property.department,
      streetAddress: property.neighborhood ?? undefined,
      addressCountry: "CO",
    },
    offers: {
      "@type": "Offer",
      price: property.price,
      priceCurrency: "COP",
      availability: "https://schema.org/InStock",
    },
  };

  return (
    <div className="min-h-full bg-zinc-50 dark:bg-black">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 lg:pb-6">
        <OwnerActions
          id={property.id}
          ownerId={property.owner_id}
          editHref={`${path}/editar`}
        />

        <Gallery images={property.property_images ?? []} title={property.title} />

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-5 lg:col-span-2">
            {/* Box: cabecera */}
            <section className={box}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {property.featured && (
                    <span className="rounded-full bg-amber-300 px-3 py-1 text-xs font-semibold text-zinc-900">
                      ★ Destacado
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-700 px-3 py-1 text-xs font-semibold text-white">
                    {OPERATION_LABELS[property.operation]}
                  </span>
                  <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {TYPE_LABELS[property.type]}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ShareButton title={property.title} />
                  <FavoriteButton propertyId={property.id} />
                </div>
              </div>

              <p className="mt-3 text-3xl font-extrabold tracking-tight text-emerald-800 dark:text-emerald-400">
                {formatPrice(property.price)}
                {property.operation !== "venta" && (
                  <span className="text-base font-normal text-zinc-500">
                    {" / mes"}
                  </span>
                )}
              </p>
              <h1 className="mt-1 text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50">
                {property.title}
              </h1>
              <p className="mt-1 flex items-center gap-1 text-zinc-500">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0" aria-hidden="true">
                  <path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z" />
                  <circle cx="12" cy="10" r="2.5" />
                </svg>
                {[property.neighborhood, property.city, property.department]
                  .filter(Boolean)
                  .join(", ")}
              </p>
              {property.published_at && (
                <p className="mt-1 text-xs text-zinc-400">
                  Publicado el{" "}
                  {new Date(property.published_at).toLocaleDateString("es-CO", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}{" "}
                  · Cód. {property.code ?? property.ref}
                </p>
              )}

              {!!property.admon_fee && (
                <p className="mt-2 text-sm text-zinc-500">
                  + Administración {formatPrice(property.admon_fee)}/mes
                </p>
              )}
              {property.price_negotiable && (
                <p className="mt-1 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  Precio negociable
                </p>
              )}

              {owner?.role === "inmobiliaria" && owner.company && (
                <a
                  href={`/inmobiliaria/${owner.agency_slug ?? owner.id}`}
                  className="mt-4 flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800/40"
                >
                  <span className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-white">
                    {owner.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={owner.avatar_url}
                        alt={owner.company ?? ""}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-emerald-700">🏠</span>
                    )}
                  </span>
                  <span className="flex-1 text-base font-semibold capitalize text-emerald-800">
                    {owner.company}
                  </span>
                  <span className="text-xs text-emerald-700">Ver →</span>
                </a>
              )}
            </section>

            {/* Box: características principales */}
            <section className={box}>
              <SectionTitle>Características</SectionTitle>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat label="Tipo" value={TYPE_LABELS[property.type]} />
                <Stat
                  label="Operación"
                  value={OPERATION_LABELS[property.operation]}
                />
                <Stat label="Habitaciones" value={property.bedrooms} />
                <Stat label="Baños" value={property.bathrooms} />
                <Stat label="Parqueaderos" value={property.parking_spots} />
                {property.area_m2 != null && (
                  <Stat label="Área" value={`${property.area_m2} m²`} />
                )}
                {property.built_area_m2 != null && (
                  <Stat
                    label="Área construida"
                    value={`${property.built_area_m2} m²`}
                  />
                )}
                {property.estrato != null && (
                  <Stat label="Estrato" value={property.estrato} />
                )}
                {property.floor != null && (
                  <Stat label="Piso" value={property.floor} />
                )}
                {property.age_years != null && (
                  <Stat label="Antigüedad" value={`${property.age_years} años`} />
                )}
                {!!property.admon_fee && (
                  <Stat
                    label="Administración"
                    value={`${formatPrice(property.admon_fee)}/mes`}
                  />
                )}
                <Stat label="Código" value={property.code ?? property.ref} />
              </div>
            </section>

            {/* Box: descripción */}
            {property.description && (
              <section className={box}>
                <SectionTitle>Descripción</SectionTitle>
                <p className="whitespace-pre-line text-zinc-600 dark:text-zinc-400">
                  {property.description}
                </p>
              </section>
            )}

            {/* Box: características del inmueble (amenidades) */}
            <CharacteristicsView property={property} amenities={amenities} />

            {/* Box: ubicación + mapa */}
            <section className={box}>
              <SectionTitle>Ubicación</SectionTitle>
              {fullAddress && (
                <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
                  {fullAddress}
                </p>
              )}
              {coords ? (
                <PropertyMapClient lat={coords.lat} lng={coords.lng} />
              ) : (
                <p className="text-sm text-zinc-400">
                  Ubicación aproximada no disponible en el mapa.
                </p>
              )}
              {property.nearby_places?.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-sm font-medium text-zinc-600 dark:text-zinc-400">
                    Lugares cercanos
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {property.nearby_places.map((p) => (
                      <span
                        key={p}
                        className="rounded-full bg-zinc-100 px-3 py-1 text-sm text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      >
                        📍 {p}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <ReportButton propertyId={property.id} />
          </div>

          <div id="contacto" className="scroll-mt-4 lg:sticky lg:top-6 lg:self-start">
            <ContactPanel
              propertyId={property.id}
              title={property.title}
              ownerName={owner?.full_name ?? "Anunciante"}
              company={owner?.company}
              contactNumber={wppNumber}
            />
          </div>
        </div>
      </main>

      {/* En celular, el contacto siempre a la mano (como en la app) */}
      <div className="fixed inset-x-0 bottom-0 z-[1100] bg-white p-3 shadow-[0_-6px_20px_-8px_rgb(4_120_87/0.35)] lg:hidden">
        <a
          href="#contacto"
          className="block rounded-lg bg-emerald-700 py-3 text-center font-semibold text-white hover:bg-emerald-800"
        >
          Contactar al anunciante
        </a>
      </div>
    </div>
  );
}

const box =
  "rounded-2xl border border-transparent bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-4 text-lg font-bold text-zinc-900 dark:text-zinc-50">
      {children}
    </h2>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/50">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="font-semibold text-zinc-900 dark:text-zinc-50">{value}</p>
    </div>
  );
}

const CAT_ORDER: AmenityCategory[] = [
  "interiores",
  "zonas_comunes",
  "sector",
  "general",
];

function CharacteristicsView({
  property,
  amenities,
}: {
  property: PropertyWithImages;
  amenities: Amenity[];
}) {
  const selectedIds = new Set(
    property.property_amenities?.map((a) => a.amenity_id) ?? [],
  );
  const selected = amenities.filter((a) => selectedIds.has(a.id));
  if (selected.length === 0) return null;

  return (
    <section className={box}>
      <SectionTitle>Características del inmueble</SectionTitle>
      <div className="flex flex-col gap-4">
        {CAT_ORDER.map((cat) => {
          const items = selected.filter((a) => a.category === cat);
          if (!items.length) return null;
          return (
            <div key={cat}>
              <p className="mb-2 text-sm font-medium text-zinc-500">
                {AMENITY_CATEGORY_LABELS[cat]}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {items.map((a) => (
                  <span
                    key={a.id}
                    className="flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  >
                    ✓ {a.name}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
