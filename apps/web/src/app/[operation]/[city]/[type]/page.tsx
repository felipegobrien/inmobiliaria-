import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  searchProperties,
  propertyPath,
  TYPE_LABELS,
  type OperationType,
  type PropertyType,
} from "@inmo/shared";
import { getServerSupabase, SITE_URL } from "@/lib/supabase-server";
import { cityPattern, resolveCity } from "@/lib/listings";
import { Header } from "@/components/Header";
import { PropertyCard } from "@/components/PropertyCard";
import { EmptyListing } from "@/components/EmptyListing";
import { Breadcrumbs, JsonLd } from "@/components/Seo";

export const revalidate = 60;

const VALID_OPS = ["venta", "arriendo"] as const;
const opCap = (op: string) => (op === "arriendo" ? "Arriendo" : "Venta");
const opWord = (op: string) => (op === "arriendo" ? "en arriendo" : "en venta");

export async function generateMetadata({
  params,
}: {
  params: Promise<{ operation: string; city: string; type: string }>;
}): Promise<Metadata> {
  const { operation, city, type } = await params;
  if (
    !(VALID_OPS as readonly string[]).includes(operation) ||
    !(type in TYPE_LABELS)
  )
    return {};
  const supabase = getServerSupabase();
  const cityName = await resolveCity(supabase, city);
  if (!cityName) return {};
  const { count } = await searchProperties(supabase, {
    operation: operation as OperationType,
    city: cityPattern(cityName),
    type: type as PropertyType,
    pageSize: 1,
  }).catch(() => ({ count: 1 }));
  const plural = TYPE_LABELS[type as PropertyType];
  const title = `${plural} ${opWord(operation)} en ${cityName}`;
  const description = `${plural} ${opWord(operation)} en ${cityName}. Mira fotos, precios y contacta directamente al anunciante.`;
  return {
    title,
    description,
    alternates: { canonical: `/${operation}/${city}/${type}` },
    // Sin inmuebles la página funciona, pero no se ofrece a Google.
    ...(count === 0 ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/${operation}/${city}/${type}`,
    },
  };
}

export default async function TypeListingPage({
  params,
}: {
  params: Promise<{ operation: string; city: string; type: string }>;
}) {
  const { operation, city, type } = await params;
  if (
    !(VALID_OPS as readonly string[]).includes(operation) ||
    !(type in TYPE_LABELS)
  )
    notFound();

  const supabase = getServerSupabase();
  const cityName = await resolveCity(supabase, city);
  if (!cityName) notFound();

  const { data: results } = await searchProperties(supabase, {
    operation: operation as OperationType,
    city: cityPattern(cityName),
    type: type as PropertyType,
    pageSize: 50,
  });

  const plural = TYPE_LABELS[type as PropertyType];

  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${plural} ${opWord(operation)} en ${cityName}`,
    numberOfItems: results.length,
    itemListElement: results.slice(0, 25).map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}${propertyPath(p)}`,
    })),
  };

  return (
    <div className="min-h-full bg-zinc-50 dark:bg-black">
      <Header />
      <JsonLd data={itemList} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Breadcrumbs
          items={[
            { name: "Inicio", href: "/" },
            { name: opCap(operation), href: `/${operation}/${city}` },
            { name: cityName, href: `/${operation}/${city}` },
            { name: plural, href: `/${operation}/${city}/${type}` },
          ]}
        />
        <h1 className="mt-3 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          {plural} {opWord(operation)} en {cityName}
        </h1>
        <p className="mt-2 max-w-3xl text-zinc-500">
          {results.length > 0
            ? `${results.length} ${plural.toLowerCase()}`
            : plural}{" "}
          {opWord(operation)} en {cityName}. Compara precios, revisa fotos y características, y contacta
          directamente al anunciante. Encuentra {plural.toLowerCase()}{" "}
          {opWord(operation)} en {cityName} al mejor precio.
        </p>

        {results.length === 0 ? (
          <EmptyListing
            what={`${plural.toLowerCase()} ${opWord(operation)}`}
            place={cityName}
            other={{
              href: `/${operation === "venta" ? "arriendo" : "venta"}/${city}`,
              label: `Ver ${operation === "venta" ? "arriendos" : "ventas"} en ${cityName}`,
            }}
          />
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((p) => (
              <PropertyCard key={p.id} property={p} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
