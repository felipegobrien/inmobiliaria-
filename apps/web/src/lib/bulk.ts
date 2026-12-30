// Carga de inmuebles desde Excel: lee el archivo, revisa cada fila y empareja
// las fotos por el código. Sin red ni React, para poder probarlo aparte.
import { strFromU8, unzipSync } from "fflate";
import {
  COLOMBIA_DEPARTMENTS,
  TYPE_LABELS,
  type OperationType,
  type PropertyInput,
  type PropertyType,
} from "@inmo/shared";

export const MAX_ROWS = 200;
export const MAX_PHOTOS = 20;

export type BulkRow = {
  /** Número de fila en el Excel, para que la persona la encuentre. */
  line: number;
  code: string;
  data: PropertyInput;
  errors: string[];
  warnings: string[];
};

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// ---------- Archivo ----------

const MAX_XML = 40_000_000;

/** Devuelve las filas de la hoja "Inmuebles" (o la primera) como texto. */
export function readSheet(bytes: Uint8Array): string[][] {
  const bad = new Error(
    "No pudimos leer el archivo. Guárdalo como Excel (.xlsx) e inténtalo de nuevo.",
  );
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (!/^xl\/.*\.(xml|rels)$/.test(f.name)) return false;
        if (f.originalSize > MAX_XML) throw bad;
        return true;
      },
    });
  } catch {
    throw bad;
  }
  const xml = (name: string) =>
    files[name]
      ? new DOMParser().parseFromString(strFromU8(files[name]), "application/xml")
      : null;
  const all = (n: Document | Element, tag: string) =>
    Array.from(n.getElementsByTagNameNS("*", tag));
  // Las guías fonéticas (rPh) no son parte del texto.
  const text = (n: Element) =>
    all(n, "t")
      .filter((t) => (t.parentNode as Element | null)?.localName !== "rPh")
      .map((t) => t.textContent ?? "")
      .join("");

  const book = xml("xl/workbook.xml");
  if (!book) throw bad;
  const sheets = all(book, "sheet");
  const sheet =
    sheets.find((s) => plain(s.getAttribute("name") ?? "") === "inmuebles") ??
    sheets[0];
  const rid = Array.from(sheet?.attributes ?? []).find(
    (a) => a.localName === "id" && a.name !== "sheetId",
  )?.value;
  const rels = xml("xl/_rels/workbook.xml.rels");
  const target = rels
    ? all(rels, "Relationship")
        .find((r) => r.getAttribute("Id") === rid)
        ?.getAttribute("Target")
    : null;
  const path = target?.startsWith("/") ? target.slice(1) : `xl/${target}`;
  const doc = xml(path);
  if (!doc) throw bad;

  const strings = xml("xl/sharedStrings.xml");
  const shared = strings ? all(strings, "si").map(text) : [];
  const rows: string[][] = [];
  for (const r of all(doc, "row")) {
    const line = Number(r.getAttribute("r")) || rows.length + 1;
    if (line > 5000) break;
    const cells: string[] = [];
    let next = 0;
    for (const c of all(r, "c")) {
      const letters = (c.getAttribute("r") ?? "").replace(/\d/g, "");
      const col = letters
        ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1
        : next;
      next = col + 1;
      if (col > 60) continue;
      const v = all(c, "v")[0]?.textContent ?? "";
      const t = c.getAttribute("t");
      cells[col] = (
        t === "s" ? shared[Number(v)] ?? "" : t === "inlineStr" ? text(c) : t === "e" ? "" : v
      ).trim();
    }
    rows[line - 1] = Array.from(cells, (x) => x ?? "");
  }
  return Array.from(rows, (r) => r ?? []);
}

// ---------- Datos ----------

const COLUMNS: Record<string, string[]> = {
  code: ["codigo"],
  operation: ["operacion", "negocio"],
  type: ["tipo", "tipo de inmueble"],
  title: ["titulo", "titulo del anuncio"],
  description: ["descripcion"],
  price: ["precio", "precio cop", "valor", "canon"],
  admon: ["administracion", "administracion mensual"],
  estrato: ["estrato"],
  bedrooms: ["habitaciones", "alcobas"],
  bathrooms: ["banos"],
  parking: ["parqueaderos", "garajes"],
  area: ["area", "area m2", "area m", "metros"],
  department: ["departamento"],
  city: ["ciudad", "municipio"],
  neighborhood: ["barrio", "sector"],
  address: ["direccion"],
};
const REQUIRED = ["code", "operation", "type", "price", "department", "city"];

const TYPES: Record<string, PropertyType> = {
  ...(Object.fromEntries(
    (Object.keys(TYPE_LABELS) as PropertyType[]).map((t) => [t, t]),
  ) as Record<string, PropertyType>),
  apto: "apartamento",
  "aparta estudio": "apartaestudio",
  estudio: "apartaestudio",
  "local comercial": "local",
  terreno: "lote",
  "casa campestre": "casa",
  "casa finca": "finca",
  garaje: "parqueadero",
};

const operationOf = (s: string): OperationType | null => {
  const p = plain(s);
  const sale = /\b(venta|vender|vendo)\b/.test(p);
  const rent = /\b(arriendo|arrendar|alquiler|renta)\b/.test(p);
  return sale && rent ? "venta_arriendo" : sale ? "venta" : rent ? "arriendo" : null;
};

/** "$ 1.250.000", "85,5 m²" o 85.5 → número. null si no se entiende. */
export function toNumber(raw: string): number | null {
  let s = raw.replace(/\s|\$|cop/gi, "").replace(/m(2|²|ts?2?)?$/i, "");
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(s)) return Number(s);
  if (!/^\d[\d.,]*$/.test(s)) return null;
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  else {
    // El último signo separa los decimales; los demás, los miles.
    const i = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
    if (i >= 0) {
      const whole = s.slice(0, i).replace(/[.,]/g, "");
      s = `${whole}.${s.slice(i + 1)}`;
    }
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// Ciudades que suelen llegar sin tilde: así caen en la misma búsqueda.
const CITIES = [
  "Medellín", "Bogotá", "Itagüí", "Cúcuta", "Ibagué", "Popayán", "Montería",
  "Chía", "Zipaquirá", "Facatativá", "Fusagasugá", "Jamundí", "Tuluá",
  "Apartadó", "Quibdó", "Girón", "Envigado", "Sabaneta", "Bello", "Rionegro",
  "Cali", "Barranquilla", "Cartagena", "Santa Marta", "Bucaramanga", "Pereira",
  "Manizales", "Armenia", "Neiva", "Villavicencio", "Pasto", "La Ceja",
  "La Estrella", "El Retiro", "Copacabana", "Guarne", "Marinilla", "Girardota",
  "Santa Fe de Antioquia", "Dosquebradas", "Soacha", "Cajicá", "Floridablanca",
];
const small = new Set(["de", "del", "la", "las", "los", "el", "y"]);
const properName = (s: string) =>
  s === s.toUpperCase() || s === s.toLowerCase()
    ? s
        .toLowerCase()
        .split(/\s+/)
        .map((w, i) => (i && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(" ")
    : s;
const cityOf = (s: string) => {
  const p = plain(s).replace(/ d ?c$/, "");
  return CITIES.find((c) => plain(c) === p) ?? properName(s);
};
const departmentOf = (s: string) => {
  const p = plain(s);
  if (/^bogota/.test(p)) return "Bogotá D.C.";
  if (p === "valle") return "Valle del Cauca";
  return COLOMBIA_DEPARTMENTS.find((d) => plain(d) === p) ?? null;
};

export function parseRows(rows: string[][]): BulkRow[] {
  const find = (row: string[]) => {
    const map: Record<string, number> = {};
    row.forEach((h, i) => {
      const p = plain(h);
      for (const k in COLUMNS)
        if (map[k] === undefined && COLUMNS[k].includes(p)) map[k] = i;
    });
    return map;
  };
  const at = rows.slice(0, 15).findIndex((r) => {
    const m = find(r);
    return m.code !== undefined && m.price !== undefined;
  });
  if (at < 0)
    throw new Error(
      "No encontramos los títulos de las columnas. Usa la plantilla de Ercada sin borrar la primera fila.",
    );
  const cols = find(rows[at]);
  const missing = REQUIRED.filter((k) => cols[k] === undefined);
  if (missing.length)
    throw new Error(
      `Al archivo le faltan estas columnas: ${missing.map((k) => COLUMNS[k][0]).join(", ")}. Usa la plantilla de Ercada.`,
    );

  const out: BulkRow[] = [];
  const seen = new Map<string, number>();
  rows.slice(at + 1).forEach((r, i) => {
    if (!r.some((c) => c)) return;
    const line = at + 2 + i;
    const get = (k: string) => (cols[k] === undefined ? "" : r[cols[k]] ?? "").trim();
    const errors: string[] = [];
    const warnings: string[] = [];
    const whole = (k: string, label: string, max: number) => {
      const raw = get(k);
      if (!raw) return null;
      const n = toNumber(raw);
      if (n === null || !Number.isInteger(n) || n > max) {
        errors.push(`${label}: “${raw}” no es un número válido`);
        return null;
      }
      return n;
    };

    const code = get("code").replace(/\.0$/, "");
    if (!code) errors.push("Falta el código");
    else if (code.length > 40) errors.push("El código es muy largo (máximo 40 letras)");
    else {
      const twin = seen.get(code.toLowerCase());
      if (twin) errors.push(`El código está repetido en la fila ${twin}`);
      else seen.set(code.toLowerCase(), line);
    }

    const operation = operationOf(get("operation"));
    if (!operation)
      errors.push(
        get("operation")
          ? `Operación: “${get("operation")}” no la reconocemos. Usa Venta, Arriendo o Venta y arriendo`
          : "Falta la operación (Venta o Arriendo)",
      );
    const type = TYPES[plain(get("type"))] ?? null;
    if (!type)
      errors.push(
        get("type") ? `Tipo: “${get("type")}” no lo reconocemos` : "Falta el tipo de inmueble",
      );

    const price = get("price") ? toNumber(get("price")) : null;
    if (!get("price")) errors.push("Falta el precio");
    else if (price === null || price > 1e12)
      errors.push(`Precio: “${get("price")}” no es válido. Escribe solo el número completo`);
    else if (price < 100_000)
      errors.push(`Precio: ${price} parece incompleto. Escríbelo con todos los ceros`);
    else if (operation === "venta" && price < 10_000_000)
      warnings.push("El precio parece bajo para una venta");
    else if (operation === "arriendo" && price > 100_000_000)
      warnings.push("El precio parece alto para un arriendo");

    const admon = get("admon") ? toNumber(get("admon")) : 0;
    if (admon === null) errors.push(`Administración: “${get("admon")}” no es válida`);
    const estrato = get("estrato") ? toNumber(get("estrato")) : null;
    if (get("estrato") && ![1, 2, 3, 4, 5, 6].includes(estrato ?? 0))
      errors.push(`Estrato: “${get("estrato")}” no es válido. Va de 1 a 6`);
    const bedrooms = whole("bedrooms", "Habitaciones", 99);
    const bathrooms = whole("bathrooms", "Baños", 99);
    const parking = whole("parking", "Parqueaderos", 999);
    const area = get("area") ? toNumber(get("area")) : null;
    if (get("area") && (area === null || area <= 0 || area >= 1e8))
      errors.push(`Área: “${get("area")}” no es válida`);

    const department = departmentOf(get("department"));
    if (!department)
      errors.push(
        get("department")
          ? `Departamento: “${get("department")}” no lo reconocemos`
          : "Falta el departamento",
      );
    const city = get("city") ? cityOf(get("city")) : "";
    if (!city) errors.push("Falta la ciudad");
    const neighborhood = get("neighborhood") ? properName(get("neighborhood")) : "";
    if (!get("description")) warnings.push("Sin descripción");
    if (!neighborhood && !get("address"))
      warnings.push("Sin barrio ni dirección: en el mapa quedará en el centro de la ciudad");

    const verb =
      operation === "arriendo" ? "en arriendo" : operation === "venta" ? "en venta" : "en venta o arriendo";
    const title =
      get("title") ||
      (type ? `${TYPE_LABELS[type]} ${verb} en ${neighborhood || city}` : "");
    if (title.length > 150) errors.push("El título es muy largo (máximo 150 letras)");

    out.push({
      line,
      code,
      errors,
      warnings,
      data: {
        title,
        description: get("description") || null,
        operation: operation ?? "venta",
        type: type ?? "apartamento",
        status: "activo",
        price: Math.round(price ?? 0),
        admon_fee: Math.round(admon ?? 0),
        price_negotiable: false,
        estrato: estrato || null,
        bedrooms: bedrooms ?? 0,
        bathrooms: bathrooms ?? 0,
        parking_spots: parking ?? 0,
        area_m2: area,
        built_area_m2: null,
        floor: null,
        age_years: null,
        department: department ?? "",
        city,
        neighborhood: neighborhood || null,
        address: get("address") || null,
        nearby_places: [],
        code,
      },
    });
  });
  if (!out.length) throw new Error("El archivo no tiene inmuebles. Llena la hoja “Inmuebles”.");
  if (out.length > MAX_ROWS)
    throw new Error(
      `El archivo tiene ${out.length} inmuebles. Sube máximo ${MAX_ROWS} por archivo.`,
    );
  return out;
}

// ---------- Fotos ----------

type Photo = { name: string; webkitRelativePath?: string };

/**
 * Asigna cada foto al inmueble cuyo código esté al comienzo del nombre
 * ("A12-1.jpg") o sea el nombre de su carpeta ("A12/sala.jpg").
 */
export function matchPhotos<T extends Photo>(codes: string[], photos: T[]) {
  const byLength = [...codes].filter(Boolean).sort((a, b) => b.length - a.length);
  const starts = (name: string, code: string) => {
    const n = name.toLowerCase();
    const c = code.toLowerCase();
    return n.startsWith(c) && !/[\p{L}\d]/u.test(n.charAt(c.length));
  };
  const found: Record<string, T[]> = {};
  const lost: T[] = [];
  const path = (p: T) => p.webkitRelativePath || p.name;
  for (const p of [...photos].sort((a, b) =>
    path(a).localeCompare(path(b), "es", { numeric: true }),
  )) {
    const folder = path(p).split("/").slice(0, -1).pop() ?? "";
    const base = p.name.replace(/\.[^.]+$/, "");
    const code =
      byLength.find((c) => folder.toLowerCase() === c.toLowerCase()) ??
      byLength.find((c) => starts(base, c)) ??
      byLength.find((c) => starts(folder, c));
    if (code) (found[code] ??= []).push(p);
    else lost.push(p);
  }
  return { found, lost };
}
