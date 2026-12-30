import type { SupabaseClient } from "@supabase/supabase-js";

// Temas y personalización de la página de cada inmobiliaria (tabla agency_sites).
// Los estilos de cada tema están en components/site/site.css.

export type ThemeId =
  | "clasico"
  | "portada"
  | "elegante"
  | "nocturno"
  | "vibrante"
  | "catalogo";

export const THEMES: {
  id: ThemeId;
  name: string;
  hint: string;
  color: string;
  /** Si el tema muestra la foto de portada. */
  cover: boolean;
}[] = [
  { id: "clasico", name: "Clásico", hint: "Texto y foto lado a lado", color: "#1d4b8f", cover: true },
  { id: "portada", name: "Portada", hint: "Foto grande con el buscador encima", color: "#1c6b47", cover: true },
  { id: "elegante", name: "Elegante", hint: "Fotos grandes y letra fina", color: "#6b2545", cover: false },
  { id: "nocturno", name: "Nocturno", hint: "Fondo oscuro", color: "#b4432b", cover: false },
  { id: "vibrante", name: "Vibrante", hint: "Colores fuertes y letra grande", color: "#5a36d6", cover: true },
  { id: "catalogo", name: "Catálogo", hint: "Lista compacta con filtros al lado", color: "#0d5c63", cover: false },
];

// Todos dejan leer texto blanco encima.
export const COLORS: [string, string][] = [
  ["#1c6b47", "Verde"],
  ["#1d4b8f", "Azul"],
  ["#6b2545", "Vino"],
  ["#0d5c63", "Turquesa oscuro"],
  ["#5a36d6", "Violeta"],
  ["#b4432b", "Terracota"],
  ["#26303a", "Gris oscuro"],
];

export type SiteSettings = {
  theme: ThemeId;
  color: string | null;
  cover_url: string | null;
  title: string | null;
  intro: string | null;
  about: string | null;
  show_search: boolean;
  show_about: boolean;
  show_whatsapp: boolean;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  theme: "portada",
  color: null,
  cover_url: null,
  title: null,
  intro: null,
  about: null,
  show_search: true,
  show_about: true,
  show_whatsapp: true,
};

/** Inmuebles que se cargan de una vez. */
export const SITE_PAGE_SIZE = 12;

export const DEFAULT_TITLE = "Encuentra tu próximo hogar";
export const defaultIntro = (city: string | null) =>
  `Inmuebles en venta y arriendo${city ? ` en ${city}` : ""}.`;

export const themeOf = (id: ThemeId) =>
  THEMES.find((t) => t.id === id) ?? THEMES[1];

/** Personalización guardada, o la de por defecto si no hay. */
export async function getSiteSettings(
  supabase: SupabaseClient,
  ownerId: string,
): Promise<SiteSettings> {
  const { data, error } = await supabase
    .from("agency_sites")
    .select(Object.keys(DEFAULT_SETTINGS).join(", "))
    .eq("owner_id", ownerId)
    .maybeSingle();
  if (error) throw error;
  return { ...DEFAULT_SETTINGS, ...(data as Partial<SiteSettings> | null) };
}
