// Enlaces internos para SEO: ciudades y tipos destacados.
// Se usan en la portada y el pie de página para que Google
// descubra y enlace las páginas de aterrizaje (operación/ciudad/tipo).

import { slugify } from "./slug";
import type { OperationType, PropertyType } from "@inmo/shared";

/** Ciudades principales de Colombia (nombre visible + slug de URL). */
export const TOP_CITIES: { name: string; slug: string }[] = [
  { name: "Bogotá", slug: "bogota" },
  { name: "Medellín", slug: "medellin" },
  { name: "Cali", slug: "cali" },
  { name: "Barranquilla", slug: "barranquilla" },
  { name: "Cartagena", slug: "cartagena" },
  { name: "Bucaramanga", slug: "bucaramanga" },
  { name: "Pereira", slug: "pereira" },
  { name: "Santa Marta", slug: "santa-marta" },
  { name: "Cúcuta", slug: "cucuta" },
  { name: "Manizales", slug: "manizales" },
  { name: "Villavicencio", slug: "villavicencio" },
  { name: "Ibagué", slug: "ibague" },
];

/** Otras ciudades que también tienen página, aunque no salgan en los menús. */
const MORE_CITIES = [
  "Armenia", "Neiva", "Popayán", "Pasto", "Montería", "Sincelejo",
  "Valledupar", "Riohacha", "Tunja", "Yopal", "Quibdó", "Florencia",
  "Envigado", "Itagüí", "Sabaneta", "Bello", "La Estrella", "Copacabana",
  "Rionegro", "La Ceja", "El Retiro", "Marinilla", "Guarne", "Apartadó",
  "Soacha", "Chía", "Cajicá", "Zipaquirá", "Mosquera", "Madrid", "Funza",
  "Fusagasugá", "Girardot", "Palmira", "Jamundí", "Yumbo", "Buenaventura",
  "Tuluá", "Soledad", "Puerto Colombia", "Floridablanca", "Girón",
  "Piedecuesta", "Barrancabermeja", "Dosquebradas", "Santa Rosa de Cabal",
  "Villamaría", "Sogamoso", "Duitama",
];

/** Nombre de una ciudad conocida según su URL ("cucuta" → "Cúcuta"). */
export function knownCity(slug: string): string | null {
  return (
    TOP_CITIES.find((c) => c.slug === slug)?.name ??
    MORE_CITIES.find((c) => slugify(c) === slug) ??
    null
  );
}

/** Tipos de inmueble destacados para enlazado interno. */
export const TOP_TYPES: PropertyType[] = [
  "apartamento",
  "casa",
  "apartaestudio",
  "local",
  "oficina",
  "finca",
];

export const OPERATIONS: OperationType[] = ["venta", "arriendo"];
