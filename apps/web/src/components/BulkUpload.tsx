"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createProperty,
  formatPrice,
  geocodeAddress,
  isAgencyPromoActive,
  uploadPropertyImage,
  TYPE_LABELS,
} from "@inmo/shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import {
  MAX_PHOTOS,
  MAX_ROWS,
  matchPhotos,
  parseRows,
  readSheet,
  type BulkRow,
} from "@/lib/bulk";

const PATH = "/inmobiliarias/cargar";
const TEMPLATE = "/plantilla-inmuebles-ercada.xlsx";
const card = "rounded-2xl bg-white p-5 shadow-sm sm:p-8";
const button =
  "rounded-xl bg-emerald-700 px-6 py-3.5 text-center font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60";
const outline =
  "inline-block cursor-pointer rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-center text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100 focus-within:ring-2 focus-within:ring-emerald-600";
const PICTURE = /\.(jpe?g|png|webp|heic|heif)$/i;

type Result = { state: "ok" | "error"; text?: string; id?: string };

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Achica la foto antes de subirla: carga más rápido y ocupa menos. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * k);
  canvas.height = Math.round(img.height * k);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // los PNG transparentes no quedan negros
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const blob = await new Promise<Blob | null>((ok) =>
    canvas.toBlob(ok, "image/jpeg", 0.82),
  );
  if (!blob) throw new Error("foto");
  return blob;
}

/** La inmobiliaria sube muchos inmuebles a la vez desde un Excel. */
export function BulkUpload() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [agency, setAgency] = useState<{ promo: boolean } | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [photos, setPhotos] = useState<File[]>([]);
  const [taken, setTaken] = useState<Set<string>>(new Set());
  const [skipBare, setSkipBare] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Record<number, Result>>({});
  const [current, setCurrent] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const stop = useRef(false);
  const running = useRef(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const publishing = current !== null;

  // Si el código lo usa otra inmobiliaria, se le agrega esta terminación.
  const suffix = `-${(userId ?? "").slice(0, 4)}`;

  const loadMine = async () => {
    const { data, error: e } = await supabase
      .from("properties")
      .select("code")
      .eq("owner_id", userId!)
      .limit(5000);
    if (e) throw e;
    const set = new Set(
      ((data ?? []) as { code: string | null }[]).map((r) =>
        (r.code ?? "").toLowerCase(),
      ),
    );
    setTaken(set);
    return set;
  };

  useEffect(() => {
    if (loading) return;
    if (!userId) {
      router.replace(`/login?redirect=${encodeURIComponent(PATH)}`);
      return;
    }
    supabase
      .from("profiles")
      .select("role, agency_promo_until")
      .eq("id", userId)
      .maybeSingle()
      .then(async ({ data, error: e }) => {
        if (e) return setError("No pudimos conectarnos. Recarga la página.");
        if (data?.role !== "inmobiliaria") return setBlocked(true);
        try {
          await loadMine();
          setAgency({ promo: isAgencyPromoActive(data.agency_promo_until) });
        } catch {
          setError("No pudimos conectarnos. Recarga la página.");
        }
      });
  }, [loading, userId, router]); // eslint-disable-line react-hooks/exhaustive-deps

  // Elegir una carpeta completa: React no conoce este atributo.
  useEffect(() => {
    folderInput.current?.setAttribute("webkitdirectory", "");
  });

  // Cerrar la pestaña a mitad de camino dejaría inmuebles sin subir.
  useEffect(() => {
    if (!publishing) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [publishing]);

  const openSheet = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    setResults({});
    setFinished(false);
    try {
      if (!/\.xlsx$/i.test(f.name))
        throw new Error(
          "Ese archivo no es .xlsx. En Excel o Google Sheets, guárdalo como “Libro de Excel (.xlsx)”.",
        );
      if (f.size > 10_000_000) throw new Error("El archivo pesa demasiado (máximo 10 MB).");
      setRows(parseRows(readSheet(new Uint8Array(await f.arrayBuffer()))));
      setFileName(f.name);
    } catch (e) {
      setRows([]);
      setFileName("");
      setError((e as Error).message);
    }
  };

  const { found, lost } = useMemo(
    () => matchPhotos(rows.map((r) => r.code), photos),
    [rows, photos],
  );
  // Una miniatura por inmueble; se liberan al cambiar de fotos.
  const thumbs = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(found).map(([c, l]) => [c, URL.createObjectURL(l[0])]),
      ),
    [found],
  );
  useEffect(
    () => () => Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u)),
    [thumbs],
  );

  const mine = (r: BulkRow, set = taken) => {
    const c = r.code.toLowerCase();
    return !!c && (set.has(c) || set.has(c + suffix));
  };
  const status = (r: BulkRow) =>
    results[r.line]?.state === "ok"
      ? "done"
      : r.errors.length
        ? "bad"
        : mine(r)
          ? "repeat"
          : skipBare && !found[r.code]
            ? "skip"
            : "ready";
  const count = (s: string) => rows.filter((r) => status(r) === s).length;
  const ready = rows.filter((r) => status(r) === "ready");
  const bad = count("bad");
  const bare = rows.filter(
    (r) =>
      !r.errors.length &&
      !mine(r) &&
      !found[r.code] &&
      results[r.line]?.state !== "ok",
  ).length;
  const done = Object.values(results).filter((r) => r.state === "ok").length;
  const failed = Object.values(results).filter((r) => r.state === "error").length;

  const publish = async () => {
    if (!userId || !agency || running.current) return;
    running.current = true;
    stop.current = false;
    setFinished(false);
    setError(null);
    const list = ready;
    const spots = new Map<string, { lat: number; lng: number } | null>();
    let last = 0;
    // El buscador de direcciones acepta una consulta por segundo.
    const locate = async (q: string) => {
      if (!spots.has(q)) {
        const wait = last + 1100 - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        last = Date.now();
        spots.set(q, await geocodeAddress(q));
      }
      return spots.get(q) ?? null;
    };

    for (const [i, row] of list.entries()) {
      if (stop.current) break;
      setCurrent(i);
      const d = row.data;
      let result: Result;
      try {
        const place = [d.city, d.department].filter(Boolean).join(", ");
        const spot =
          (d.address && (await locate(`${d.address}, ${place}`))) ||
          (d.neighborhood && (await locate(`${d.neighborhood}, ${place}`))) ||
          (await locate(place));

        const files = (found[row.code] ?? []).slice(0, MAX_PHOTOS);
        const urls: (string | null)[] = files.map(() => null);
        let unread = 0;
        for (let k = 0; k < files.length; k += 3) {
          await Promise.all(
            files.slice(k, k + 3).map(async (f, j) => {
              let blob: Blob;
              try {
                blob = await shrink(f);
              } catch {
                unread++; // formato que el navegador no abre
                return;
              }
              urls[k + j] = await uploadPropertyImage(supabase, userId, blob, "jpg");
            }),
          );
        }

        const now = new Date();
        const payload = {
          ...d,
          latitude: spot?.lat ?? null,
          longitude: spot?.lng ?? null,
          plan: agency.promo ? "destacado" : "estandar",
          featured: agency.promo,
          featured_at: agency.promo ? now.toISOString() : null,
          expires_at: new Date(now.getTime() + 30 * 86400000).toISOString(),
        };
        const good = urls.filter((u): u is string => !!u);
        const notes: string[] = [];
        let id: string;
        try {
          id = await createProperty(supabase, userId, payload, good);
        } catch (e) {
          if ((e as { code?: string }).code !== "23505") throw e;
          id = await createProperty(
            supabase,
            userId,
            { ...payload, code: row.code + suffix },
            good,
          );
          notes.push(`Ese código ya existía en Ercada: quedó como ${row.code}${suffix}`);
        }
        if (unread) notes.push(`${plural(unread, "foto no se pudo abrir", "fotos no se pudieron abrir")}`);
        result = { state: "ok", id, text: notes.join(". ") };
      } catch {
        result = {
          state: "error",
          text: "No se pudo publicar. Revisa tu internet y vuelve a intentarlo",
        };
        // Pudo quedar creado sin fotos justo antes de fallar.
        const set = await loadMine().catch(() => null);
        if (set && mine(row, set))
          result = { state: "ok", text: "Quedó publicado, pero revisa sus fotos en Mis inmuebles" };
      }
      setResults((r) => ({ ...r, [row.line]: result }));
    }
    setCurrent(null);
    setFinished(true);
    running.current = false;
  };

  if (blocked)
    return (
      <div className={card}>
        <h1 className="text-2xl font-bold text-zinc-900">
          Esta pantalla es para inmobiliarias
        </h1>
        <p className="mt-2 text-zinc-600">
          Registra tu inmobiliaria gratis. Cuando la activemos podrás subir aquí
          todos tus inmuebles juntos.
        </p>
        <Link href="/inmobiliarias" className={`${outline} mt-5`}>
          Registrar mi inmobiliaria
        </Link>
      </div>
    );

  const alert = error && (
    <p role="alert" className="rounded-xl bg-red-50 p-4 font-medium text-red-700">
      {error}
    </p>
  );
  if (!agency)
    return alert || <p className="p-10 text-center text-zinc-500">Cargando…</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className={card}>
        <Link href="/inmobiliarias" className="text-sm font-semibold text-emerald-800">
          ← Mi inmobiliaria
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-zinc-900 sm:text-3xl">
          Sube tus inmuebles desde Excel
        </h1>
        <p className="mt-2 text-zinc-600">
          Hasta {MAX_ROWS} por archivo. Antes de publicar verás cómo quedan y qué
          falta corregir.
        </p>

        <ol className="mt-6 flex flex-col gap-6">
          <Step n={1} title="Descarga y llena la plantilla">
            <p>
              Una fila por inmueble. El código es el que ya usas en tu
              inmobiliaria.
            </p>
            <a href={TEMPLATE} download className={`${outline} mt-3`}>
              Descargar plantilla
            </a>
          </Step>
          <Step n={2} title="Sube el Excel">
            <label className={`${outline} mt-1 ${publishing ? "pointer-events-none opacity-60" : ""}`}>
              {fileName ? "Cambiar archivo" : "Elegir archivo"}
              <input
                id="archivo-excel"
                type="file"
                accept=".xlsx"
                disabled={publishing}
                className="sr-only"
                onChange={(e) => {
                  void openSheet(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            {fileName && <p className="mt-2 break-all text-sm text-zinc-600">{fileName}</p>}
          </Step>
          <Step n={3} title="Agrega las fotos">
            <p>
              Empieza el nombre de cada foto con el código del inmueble:{" "}
              <b>A12-1.jpg</b>, <b>A12-2.jpg</b>. También sirve una carpeta por
              inmueble, con el código como nombre. La primera será la portada.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { id: "fotos-carpeta", text: "Elegir una carpeta", ref: folderInput },
                { id: "fotos-sueltas", text: "Elegir fotos", ref: undefined },
              ].map((x) => (
                <label
                  key={x.id}
                  className={`${outline} ${publishing ? "pointer-events-none opacity-60" : ""}`}
                >
                  {x.text}
                  <input
                    id={x.id}
                    ref={x.ref}
                    type="file"
                    multiple
                    accept="image/*"
                    disabled={publishing}
                    className="sr-only"
                    onChange={(e) => {
                      const list = Array.from(e.target.files ?? []).filter(
                        (f) => PICTURE.test(f.name) && !f.name.startsWith("."),
                      );
                      if (list.length) setPhotos(list);
                      e.target.value = "";
                    }}
                  />
                </label>
              ))}
            </div>
            {photos.length > 0 && (
              <p className="mt-2 text-sm text-zinc-600">
                {plural(photos.length, "foto elegida", "fotos elegidas")}
                {rows.length > 0 && lost.length > 0 && (
                  <span className="font-medium text-amber-800">
                    {" "}
                    · {plural(lost.length, "no coincide", "no coinciden")} con ningún
                    código (por ejemplo, {lost[0].name})
                  </span>
                )}
              </p>
            )}
          </Step>
        </ol>
      </div>

      {alert}

      {rows.length > 0 && (
        <div className={card}>
          <h2 className="text-xl font-bold text-zinc-900">
            {finished
              ? `${plural(done, "inmueble publicado", "inmuebles publicados")}`
              : `${plural(ready.length, "inmueble listo", "inmuebles listos")} para publicar`}
          </h2>
          <ul className="mt-2 text-zinc-600">
            {bad > 0 && (
              <li>
                {plural(bad, "tiene un error y no se publicará", "tienen errores y no se publicarán")}.
                Corrígelos en el Excel y vuelve a subirlo.
              </li>
            )}
            {count("repeat") > 0 && !finished && (
              <li>{plural(count("repeat"), "ya estaba publicado y no se repite", "ya estaban publicados y no se repiten")}.</li>
            )}
            {finished && failed > 0 && (
              <li className="font-medium text-red-700">
                {plural(failed, "no se pudo publicar", "no se pudieron publicar")}.
              </li>
            )}
          </ul>
          {bare > 0 && !publishing && ready.length + count("skip") > 0 && (
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-zinc-700">
              <input
                id="sin-fotos"
                type="checkbox"
                checked={skipBare}
                onChange={(e) => setSkipBare(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-emerald-700"
              />
              No publicar los que no tienen fotos ({bare})
            </label>
          )}

          <div className="mt-5" aria-live="polite">
            {publishing ? (
              <>
                <p className="font-semibold text-zinc-900">
                  Publicando {current + 1}… No cierres esta página.
                </p>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-zinc-200">
                  <div
                    className="h-full rounded-full bg-emerald-700 transition-[width]"
                    style={{
                      width: `${(100 * (done + failed)) / Math.max(1, done + failed + ready.length)}%`,
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stop.current = true;
                  }}
                  className={`${outline} mt-3`}
                >
                  Detener después de este
                </button>
              </>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                {ready.length > 0 && (
                  <button type="button" onClick={() => void publish()} className={button}>
                    {finished
                      ? `Publicar los ${ready.length} que faltan`
                      : `Publicar ${plural(ready.length, "inmueble", "inmuebles")} gratis`}
                  </button>
                )}
                {finished && done > 0 && (
                  <Link href="/mis-inmuebles" className={ready.length ? outline : button}>
                    Ver mis inmuebles
                  </Link>
                )}
              </div>
            )}
          </div>

          <ul className="mt-6 divide-y divide-zinc-200 border-t border-zinc-200">
            {rows.map((r) => {
              const s = status(r);
              const res = results[r.line];
              const list = found[r.code] ?? [];
              const d = r.data;
              return (
                <li key={r.line} className="flex gap-4 py-4">
                  {thumbs[r.code] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbs[r.code]}
                      alt=""
                      className="h-20 w-24 shrink-0 rounded-lg bg-zinc-100 object-cover"
                    />
                  ) : (
                    <span className="flex h-20 w-24 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-center text-sm text-zinc-500">
                      Sin fotos
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <p className="break-words font-semibold text-zinc-900">
                        {d.title || "Sin título"}
                      </p>
                      <p className={`text-sm font-semibold ${TONE[s]}`}>{LABEL[s]}</p>
                    </div>
                    {s !== "bad" && (
                      <p className="text-zinc-700">
                        {formatPrice(d.price)} · {TYPE_LABELS[d.type]} ·{" "}
                        {[d.neighborhood, d.city].filter(Boolean).join(", ")}
                      </p>
                    )}
                    <p className="text-sm text-zinc-500">
                      Fila {r.line}
                      {r.code && ` · Código ${r.code}`}
                      {list.length > 0 && ` · ${plural(list.length, "foto", "fotos")}`}
                      {list.length > MAX_PHOTOS && ` (se suben las primeras ${MAX_PHOTOS})`}
                    </p>
                    {r.errors.map((e) => (
                      <p key={e} className="text-sm font-medium text-red-700">
                        {e}
                      </p>
                    ))}
                    {s === "ready" &&
                      r.warnings.map((w) => (
                        <p key={w} className="text-sm text-amber-800">
                          {w}
                        </p>
                      ))}
                    {res?.text && (
                      <p
                        className={`text-sm font-medium ${res.state === "ok" ? "text-amber-800" : "text-red-700"}`}
                      >
                        {res.text}
                      </p>
                    )}
                    {res?.id && (
                      <Link
                        href={`/inmueble/${res.id}`}
                        target="_blank"
                        className="text-sm font-semibold text-emerald-800"
                      >
                        Ver publicado
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

const LABEL: Record<string, string> = {
  ready: "Listo",
  bad: "Por corregir",
  repeat: "Ya publicado",
  skip: "No se publicará",
  done: "Publicado",
};
const TONE: Record<string, string> = {
  ready: "text-emerald-800",
  bad: "text-red-700",
  repeat: "text-zinc-600",
  skip: "text-zinc-600",
  done: "text-emerald-800",
};

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-4">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-700 font-semibold text-white">
        {n}
      </span>
      <div className="min-w-0 text-zinc-600">
        <h2 className="mb-1 text-lg font-semibold text-zinc-900">{title}</h2>
        {children}
      </div>
    </li>
  );
}
