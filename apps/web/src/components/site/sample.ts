import type { PropertyWithImages } from "@inmo/shared";
import type { Listings } from "./SiteHome";

// Inmuebles de ejemplo para la vista previa de quien aún no ha publicado.
const make = (
  n: number,
  title: string,
  neighborhood: string,
  operation: string,
  price: number,
  bedrooms: number,
  bathrooms: number,
  area_m2: number,
) =>
  ({
    id: `ejemplo-${n}`,
    title,
    neighborhood,
    city: "Medellín",
    type: "apartamento",
    operation,
    price,
    bedrooms,
    bathrooms,
    area_m2,
    property_images: [{ id: `foto-${n}`, url: `/temas/ejemplo-${n}.svg`, is_cover: true }],
  }) as unknown as PropertyWithImages;

export const SAMPLE: Listings = {
  count: 4,
  data: [
    make(1, "Apartamento con balcón", "Laureles", "venta", 485_000_000, 3, 2, 92),
    make(2, "Casa con jardín", "Belén", "venta", 890_000_000, 4, 3, 180),
    make(3, "Apartamento amoblado", "El Poblado", "arriendo", 3_200_000, 2, 2, 74),
    make(4, "Oficina iluminada", "Centro", "arriendo", 2_700_000, 0, 2, 60),
  ],
};
