"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { searchProperties, uploadPropertyImage } from "@inmo/shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import {
  agencySiteUrl,
  getAgencySiteById,
  type AgencySite,
} from "@/lib/agency-site";
import {
  COLORS,
  DEFAULT_TITLE,
  defaultIntro,
  getSiteSettings,
  SITE_PAGE_SIZE,
  THEMES,
  themeOf,
  type SiteSettings,
} from "@/lib/site-theme";
import { SiteFrame } from "./SiteFrame";
import { SiteHome, type Listings } from "./SiteHome";
import { SAMPLE } from "./sample";

const PATH = "/inmobiliarias/pagina";
const TYPES = ["image/png", "image/jpeg", "image/webp"];
const field =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-900 outline-none focus:border-emerald-600";
const outline =
  "rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-center text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100";

type Picked = { file: File; url: string };

/** Pantalla donde la inmobiliaria personaliza su página, con vista previa. */
export function SiteEditor() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [agency, setAgency] = useState<AgencySite | null>(null);
  const [draft, setDraft] = useState<SiteSettings | null>(null);
  const [listings, setListings] = useState<Listings | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "none" | "error">("loading");
  const [logo, setLogo] = useState<Picked | null>(null);
  const [cover, setCover] = useState<Picked | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    if (!loading && !userId) {
      router.replace(`/login?redirect=${encodeURIComponent(PATH)}`);
    }
  }, [loading, userId, router]);

  const load = useCallback(async () => {
    if (!userId) return;
    setState("loading");
    try {
      const [a, s, l] = await Promise.all([
        getAgencySiteById(supabase, userId),
        getSiteSettings(supabase, userId),
        searchProperties(supabase, { ownerId: userId, pageSize: SITE_PAGE_SIZE }),
      ]);
      setAgency(a);
      setDraft({ ...s, about: s.about ?? a?.bio ?? null });
      setListings(l);
      setState(a ? "ready" : "none");
    } catch {
      setState("error");
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (state === "error" || state === "none") {
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <h1 className="text-2xl font-bold text-zinc-900">
          {state === "error"
            ? "No pudimos cargar tu página"
            : "Esta pantalla es para inmobiliarias"}
        </h1>
        <p className="mt-2 text-zinc-600">
          {state === "error"
            ? "Revisa tu conexión e inténtalo de nuevo."
            : "Registra tu inmobiliaria gratis. Cuando la activemos podrás personalizar tu página aquí."}
        </p>
        {state === "error" ? (
          <button onClick={() => void load()} className={`${outline} mt-5`}>
            Reintentar
          </button>
        ) : (
          <Link href="/inmobiliarias" className={`${outline} mt-5 inline-block`}>
            Registrar mi inmobiliaria
          </Link>
        )}
      </main>
    );
  }
  if (state === "loading" || !agency || !draft || !listings || !userId) {
    return <p className="p-10 text-center text-zinc-500">Cargando…</p>;
  }

  const touch = () => {
    setDirty(true);
    setMessage(null);
  };
  const set = (patch: Partial<SiteSettings>) => {
    setDraft({ ...draft, ...patch });
    touch();
  };
  const pick = (file: File | undefined, put: (p: Picked) => void) => {
    if (!file) return;
    if (!TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) {
      setMessage({ ok: false, text: "Usa una imagen PNG, JPG o WebP de máximo 5 MB." });
      return;
    }
    put({ file, url: URL.createObjectURL(file) });
    touch();
  };
  const upload = ({ file }: Picked) =>
    uploadPropertyImage(
      supabase,
      userId,
      file,
      file.type.split("/")[1].replace("jpeg", "jpg"),
      file.type,
    );

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const next = { ...draft };
      if (cover) {
        next.cover_url = await upload(cover);
        setDraft((d) => d && { ...d, cover_url: next.cover_url });
        setCover(null);
      }
      if (logo) {
        const avatar_url = await upload(logo);
        const { error } = await supabase
          .from("profiles")
          .update({ avatar_url })
          .eq("id", userId);
        if (error) throw error;
        setAgency({ ...agency, avatar_url });
        setLogo(null);
      }
      const clean = (v: string | null) => v?.trim() || null;
      const { error } = await supabase.from("agency_sites").upsert({
        ...next,
        title: clean(next.title),
        intro: clean(next.intro),
        // Vacío a propósito: no volver a mostrar la descripción del perfil.
        about: next.about?.trim() ?? null,
        owner_id: userId,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      setDirty(false);
      setMessage({ ok: true, text: "Cambios guardados. Tu página ya los muestra." });
    } catch {
      setMessage({
        ok: false,
        text: "No pudimos guardar los cambios. Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setSaving(false);
    }
  };

  const theme = themeOf(draft.theme);
  const color = draft.color ?? theme.color;
  const url = agencySiteUrl(agency, "https://ercada.com");
  const shownAgency = { ...agency, avatar_url: logo?.url ?? agency.avatar_url };
  const shownDraft = { ...draft, cover_url: cover?.url ?? draft.cover_url };
  const isSample = listings.count === 0;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* sin permiso para copiar: el enlace queda a la vista */
    }
  };

  return (
    <main className="mx-auto grid w-full max-w-[1500px] grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 lg:grid-cols-[400px_minmax(0,1fr)]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-6 self-start rounded-2xl bg-white p-5 shadow-sm sm:p-6"
      >
        <h1 className="text-2xl font-bold text-zinc-900">Personaliza tu página</h1>

        <fieldset>
          <legend className="mb-2 font-semibold text-zinc-900">Tema</legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {THEMES.map((t) => (
              <label key={t.id} title={t.hint} className="cursor-pointer text-center text-sm">
                <input
                  type="radio"
                  name="theme"
                  checked={draft.theme === t.id}
                  onChange={() => set({ theme: t.id })}
                  className="peer sr-only"
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/temas/${t.id}.webp`}
                  alt=""
                  width={240}
                  height={180}
                  className="mb-1 w-full rounded-lg border border-zinc-200 peer-checked:ring-3 peer-checked:ring-emerald-700 peer-focus-visible:ring-3 peer-focus-visible:ring-amber-300"
                />
                <span className="text-zinc-600 peer-checked:font-bold peer-checked:text-emerald-800">
                  {t.name}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-zinc-500">{theme.hint}.</p>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-semibold text-zinc-900">Color principal</legend>
          <div className="flex flex-wrap gap-3">
            {COLORS.map(([c, name]) => (
              <label key={c} className="cursor-pointer" title={name}>
                <input
                  type="radio"
                  name="color"
                  aria-label={name}
                  checked={color === c}
                  onChange={() => set({ color: c })}
                  className="peer sr-only"
                />
                <span
                  style={{ background: c }}
                  className="block h-10 w-10 rounded-full ring-offset-3 peer-checked:ring-3 peer-checked:ring-zinc-900 peer-focus-visible:ring-3 peer-focus-visible:ring-amber-300"
                />
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <Photo label="Logo" url={shownAgency.avatar_url} fit="object-contain" onPick={(f) => pick(f, setLogo)} />
          {theme.cover && (
            <Photo label="Foto de portada" url={shownDraft.cover_url} fit="object-cover" onPick={(f) => pick(f, setCover)} />
          )}
        </div>
        {theme.cover && !shownDraft.cover_url && (
          <p className="-mt-3 text-sm text-zinc-500">
            Sin foto de portada usamos la de tu primer inmueble.
          </p>
        )}

        <label>
          <span className="mb-1.5 block font-semibold text-zinc-900">Título</span>
          <input
            value={draft.title ?? ""}
            onChange={(e) => set({ title: e.target.value })}
            placeholder={DEFAULT_TITLE}
            maxLength={80}
            className={field}
          />
        </label>
        <label>
          <span className="mb-1.5 block font-semibold text-zinc-900">Texto corto</span>
          <textarea
            value={draft.intro ?? ""}
            onChange={(e) => set({ intro: e.target.value })}
            placeholder={defaultIntro(agency.city)}
            maxLength={160}
            rows={2}
            className={field}
          />
        </label>
        <label>
          <span className="mb-1.5 block font-semibold text-zinc-900">Nosotros</span>
          <textarea
            value={draft.about ?? ""}
            onChange={(e) => set({ about: e.target.value })}
            placeholder="Cuenta quiénes son y en qué zonas trabajan."
            maxLength={1000}
            rows={4}
            className={field}
          />
        </label>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-semibold text-zinc-900">Mostrar</legend>
          {(
            [
              ["show_search", "Buscador"],
              ["show_about", "Sección Nosotros"],
              ["show_whatsapp", "Botón de WhatsApp"],
            ] as const
          ).map(([k, name]) => (
            <label key={k} className="flex cursor-pointer items-center gap-3 text-zinc-800">
              <input
                type="checkbox"
                checked={draft[k]}
                onChange={(e) => set({ [k]: e.target.checked })}
                className="h-5 w-5 accent-emerald-700"
              />
              {name}
            </label>
          ))}
        </fieldset>

        <div className="sticky bottom-0 -mx-5 -mb-5 rounded-b-2xl bg-white px-5 py-4 sm:-mx-6 sm:-mb-6 sm:px-6">
          {message && (
            <p
              role={message.ok ? "status" : "alert"}
              className={`mb-3 text-sm font-medium ${message.ok ? "text-emerald-800" : "text-red-600"}`}
            >
              {message.text}
            </p>
          )}
          <button
            type="submit"
            disabled={saving || !dirty}
            className="w-full rounded-xl bg-emerald-700 px-6 py-3.5 font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {saving ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </form>

      <section className="min-w-0 self-start lg:sticky lg:top-4" aria-label="Vista previa">
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="min-w-0 flex-1 basis-60 break-all px-2 font-semibold text-emerald-800 hover:underline"
          >
            {url.replace("https://", "")}
          </a>
          <button type="button" onClick={copy} className={outline}>
            {copied ? "¡Copiado!" : "Copiar enlace"}
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Mira nuestros inmuebles: ${url}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={outline}
          >
            WhatsApp
          </a>
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-semibold text-zinc-900">Vista previa</h2>
          {[false, true].map((p) => (
            <button
              key={String(p)}
              type="button"
              aria-pressed={phone === p}
              onClick={() => setPhone(p)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${phone === p ? "bg-emerald-700 text-white" : "bg-white text-zinc-700"}`}
            >
              {p ? "Celular" : "Computador"}
            </button>
          ))}
        </div>
        {isSample && (
          <p className="mb-3 text-sm text-zinc-600">
            Estos inmuebles son de ejemplo y solo se ven aquí. Cuando publiques los
            tuyos, aparecerán en su lugar.
          </p>
        )}
        <Preview width={phone ? 390 : 1200} key={String(phone)}>
          <SiteFrame agency={shownAgency} settings={shownDraft} base="">
            <SiteHome
              agency={shownAgency}
              settings={shownDraft}
              base=""
              initial={isSample ? SAMPLE : listings}
            />
          </SiteFrame>
        </Preview>
      </section>
    </main>
  );
}

/** Muestra la página a su ancho real, reducida para que quepa. */
function Preview({ width, children }: { width: number; children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 0, height: 0 });

  useEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const scale = Math.min(1, outer.current.clientWidth / width);
      setSize({ scale, height: inner.current.offsetHeight * scale });
    };
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, [width]);

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Vista previa de tu página"
      className="max-h-[75vh] overflow-y-auto overflow-x-hidden rounded-2xl border border-zinc-300 bg-white"
      style={width < 600 ? { maxWidth: width + 18, marginInline: "auto" } : undefined}
    >
      <div ref={outer} style={{ height: size.height, overflow: "hidden" }}>
        <div
          ref={inner}
          inert
          style={{ width, transform: `scale(${size.scale})`, transformOrigin: "0 0" }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function Photo({
  label,
  url,
  fit,
  onPick,
}: {
  label: string;
  url: string | null;
  fit: string;
  onPick: (file?: File) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 font-semibold text-zinc-900">{label}</p>
      <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-zinc-300 p-2.5 text-sm font-semibold text-emerald-800 focus-within:border-emerald-600 hover:bg-zinc-50">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className={`h-10 w-14 rounded ${fit}`} />
        )}
        {url ? "Cambiar" : "Subir foto"}
        <input
          type="file"
          aria-label={label}
          accept={TYPES.join(",")}
          onChange={(e) => {
            onPick(e.target.files?.[0]);
            e.target.value = "";
          }}
          className="sr-only"
        />
      </label>
    </div>
  );
}
