"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createAgencyRequest,
  getMyAgencyRequest,
  uploadPropertyImage,
  type AgencyRequest,
} from "@inmo/shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { agencySiteUrl } from "@/lib/agency-site";

type Profile = {
  role: string;
  agency_slug: string | null;
  agency_domain: string | null;
  phone: string | null;
  whatsapp: string | null;
};

const SIGNUP = `/registro?redirect=${encodeURIComponent("/inmobiliarias?registro=1")}`;
const LOGIN = `/login?redirect=${encodeURIComponent("/inmobiliarias?registro=1")}`;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const card = "rounded-2xl bg-white p-6 shadow-sm";

/** Registro de inmobiliarias: presentación, formulario y estado. */
export function AgencySignup({ promoDays }: { promoDays: number }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [request, setRequest] = useState<AgencyRequest | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const [p, r] = await Promise.all([
        supabase
          .from("profiles")
          .select("role, agency_slug, agency_domain, phone, whatsapp")
          .eq("id", userId)
          .maybeSingle(),
        getMyAgencyRequest(supabase, userId),
      ]);
      if (p.error) throw p.error;
      setProfile(p.data as Profile | null);
      setRequest(r);
      setFailed(false);
      // Vuelve de crear la cuenta: sigue directo al formulario.
      if (new URLSearchParams(window.location.search).has("registro")) {
        setShowForm(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setReady(true);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const checking = loading || (!!user && !ready);

  const start = () => {
    if (!user) router.push(SIGNUP);
    else setShowForm(true);
  };

  if (user && ready && failed) {
    return (
      <div className={card}>
        <h1 className="text-xl font-bold text-zinc-900">
          No pudimos cargar tu registro
        </h1>
        <p className="mt-2 text-zinc-600">
          Revisa tu conexión e inténtalo de nuevo.
        </p>
        <button onClick={() => void load()} className={primary}>
          Reintentar
        </button>
      </div>
    );
  }
  if (user && profile?.role === "inmobiliaria") {
    return <Active slug={profile.agency_slug} domain={profile.agency_domain} />;
  }
  if (user && request?.status === "pendiente") {
    return <Pending request={request} promoDays={promoDays} />;
  }
  if (user && ready && showForm) {
    return (
      <Form
        userId={user.id}
        phone={profile?.whatsapp || profile?.phone || ""}
        rejected={request?.status === "rechazada"}
        onSent={load}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-2xl bg-emerald-700 px-6 py-8 text-white shadow-md sm:px-10 sm:py-10">
        {promoDays > 0 && (
          <p className="inline-block rounded-full bg-amber-300 px-3 py-1 text-sm font-bold text-zinc-900">
            Destacados gratis por {promoDays} días
          </p>
        )}
        <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-4xl">
          Tu inmobiliaria en Ercada, gratis
        </h1>
        <p className="mt-3 max-w-md text-emerald-50">
          Reúne tus inmuebles en una página propia, con tu logo, y recibe a los
          interesados directamente.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            onClick={start}
            disabled={checking}
            className="rounded-xl bg-amber-300 px-6 py-3.5 text-lg font-semibold text-zinc-900 transition hover:bg-amber-200"
          >
            Registrar mi inmobiliaria
          </button>
          {!user && !checking && (
            <Link
              href={LOGIN}
              className="rounded-xl px-4 py-3 text-center font-semibold text-white underline-offset-4 hover:underline"
            >
              Ya tengo cuenta
            </Link>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold text-zinc-900">Qué recibes</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {[
            ["Página propia", "Todos tus inmuebles juntos, con tu logo y tu nombre."],
            promoDays > 0
              ? ["Inmuebles destacados", `Aparecen antes que los normales durante ${promoDays} días, sin costo.`]
              : ["Publicación gratis", "Tus inmuebles aparecen en la búsqueda y en el mapa."],
            ["Contacto directo", "Los interesados te escriben a ti, sin intermediarios."],
          ].map(([t, d]) => (
            <li key={t} className="rounded-2xl bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-zinc-900">{t}</h3>
              <p className="mt-1 text-sm text-zinc-500">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-xl font-bold text-zinc-900">Cómo funciona</h2>
        <ol className="mt-4 flex flex-col gap-3">
          {[
            "Crea tu cuenta y envía los datos de tu inmobiliaria.",
            "Revisamos que la empresa exista y activamos tu cuenta.",
            "Publica tus inmuebles y comparte tu página.",
          ].map((t, i) => (
            <li key={t} className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white">
                {i + 1}
              </span>
              <span className="text-zinc-700">{t}</span>
            </li>
          ))}
        </ol>
        {promoDays > 0 && (
          <p className="mt-4 text-sm text-zinc-500">
            Al terminar los {promoDays} días no hay cobro automático: publicar
            sigue siendo gratis y destacar es opcional.
          </p>
        )}
      </section>
    </div>
  );
}

function Form({
  userId,
  phone: initialPhone,
  rejected,
  onSent,
}: {
  userId: string;
  phone: string;
  rejected: boolean;
  onSent: () => Promise<void>;
}) {
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState(initialPhone);
  const [city, setCity] = useState("");
  const [nit, setNit] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const pickLogo = (file?: File) => {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      setError("El logo debe ser una imagen PNG, JPG o WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("El logo pesa más de 5 MB. Usa una imagen más liviana.");
      return;
    }
    setError(null);
    setLogo(file);
    setPreview(URL.createObjectURL(file));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingRef.current) return;
    if (!company.trim() || !city.trim()) {
      setError("Escribe el nombre de la inmobiliaria y la ciudad.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 7) {
      setError("Escribe un WhatsApp o teléfono válido.");
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setError(null);
    try {
      const logo_url = logo
        ? await uploadPropertyImage(
            supabase,
            userId,
            logo,
            logo.type.split("/")[1].replace("jpeg", "jpg"),
            logo.type,
          )
        : null;
      await createAgencyRequest(supabase, {
        user_id: userId,
        company: company.trim(),
        phone: phone.trim(),
        city: city.trim(),
        nit: nit.trim() || null,
        website: website.trim() || null,
        description: description.trim() || null,
        logo_url,
      });
      await onSent();
      window.scrollTo(0, 0);
    } catch (err) {
      const e = err as { code?: string; message?: string };
      // P0001: mensaje escrito para el usuario en la base de datos.
      setError(
        e.code === "P0001" && e.message
          ? e.message
          : "No pudimos enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.",
      );
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className={`${card} flex flex-col gap-5 sm:p-8`}>
      <div>
        <h1 className="text-2xl font-bold text-zinc-900">
          Registra tu inmobiliaria
        </h1>
        <p className="mt-1 text-zinc-500">
          Tus clientes verán el nombre, el logo y el WhatsApp.
        </p>
      </div>
      {rejected && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          No pudimos aprobar tu solicitud anterior. Revisa los datos y envíala
          de nuevo.
        </p>
      )}

      <label className="flex cursor-pointer items-center gap-4">
        <span className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-sm text-zinc-500">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Tu logo" className="h-full w-full object-contain" />
          ) : (
            "Tu logo"
          )}
        </span>
        <span>
          <span className="font-semibold text-emerald-800">
            {logo ? "Cambiar logo" : "Subir logo"}
          </span>
          <span className="block text-sm text-zinc-500">
            Opcional. PNG, JPG o WebP.
          </span>
        </span>
        <input
          type="file"
          accept={LOGO_TYPES.join(",")}
          onChange={(e) => pickLogo(e.target.files?.[0])}
          className="sr-only"
        />
      </label>

      <Field label="Nombre de la inmobiliaria" value={company} onChange={setCompany} required maxLength={80} autoComplete="organization" />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="WhatsApp" type="tel" value={phone} onChange={setPhone} required maxLength={20} autoComplete="tel" />
        <Field label="Ciudad" value={city} onChange={setCity} required maxLength={60} autoComplete="address-level2" />
        <Field label="NIT (opcional)" value={nit} onChange={setNit} maxLength={20} />
        <Field label="Página web (opcional)" value={website} onChange={setWebsite} maxLength={120} autoComplete="url" />
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-zinc-700">
          Sobre la inmobiliaria (opcional)
        </span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          maxLength={500}
          className={input}
        />
      </label>

      {error && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}
      <button type="submit" disabled={sending} className={primary}>
        {sending ? "Enviando…" : "Enviar solicitud"}
      </button>
    </form>
  );
}

function Pending({
  request,
  promoDays,
}: {
  request: AgencyRequest;
  promoDays: number;
}) {
  const steps = [
    ["Solicitud recibida", "done"],
    ["En revisión", "now"],
    ["Cuenta activa", "next"],
  ];
  return (
    <div className={`${card} sm:p-8`}>
      <h1 className="text-2xl font-bold text-zinc-900">
        Estamos revisando tu solicitud
      </h1>
      <p className="mt-1 text-zinc-500">{request.company}</p>
      <ol className="my-6 flex flex-col gap-4">
        {steps.map(([t, s], i) => (
          <li key={t} className="flex items-center gap-3" aria-current={s === "now" ? "step" : undefined}>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                s === "done"
                  ? "bg-emerald-700 text-white"
                  : s === "now"
                    ? "bg-amber-300 text-zinc-900"
                    : "bg-zinc-100 text-zinc-500"
              }`}
            >
              {s === "done" ? "✓" : i + 1}
            </span>
            <span className={s === "next" ? "text-zinc-500" : "font-semibold text-zinc-900"}>
              {t}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-zinc-600">
        Vuelve a esta página para ver el estado. Mientras tanto puedes subir tus
        inmuebles gratis
        {promoDays > 0 && ": al activar la cuenta quedarán destacados"}.
      </p>
      <Link href="/publicar" className={primary}>
        Subir un inmueble
      </Link>
    </div>
  );
}

function Active({
  slug,
  domain,
}: {
  slug: string | null;
  domain: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const url = slug
    ? agencySiteUrl({ slug, agency_domain: domain }, "https://ercada.com")
    : null;

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* sin permiso para copiar: el enlace queda a la vista */
    }
  };

  return (
    <div className={`${card} sm:p-8`}>
      <h1 className="text-2xl font-bold text-zinc-900">
        Tu inmobiliaria está activa
      </h1>
      <p className="mt-1 text-zinc-500">
        Publica tus inmuebles y comparte tu página con tus clientes.
      </p>
      {url && (
        <div className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-sm font-semibold text-zinc-900">Tu página web</p>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 block break-all text-lg font-semibold text-emerald-800 hover:underline"
          >
            {url.replace("https://", "")}
          </a>
          <div className="mt-3 grid grid-cols-1 gap-2 text-sm font-semibold sm:grid-cols-3">
            <button type="button" onClick={copy} className={linkButton}>
              {copied ? "¡Copiado!" : "Copiar enlace"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`Mira nuestros inmuebles: ${url}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={linkButton}
            >
              WhatsApp
            </a>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={linkButton}
            >
              Ver mi página
            </a>
          </div>
        </div>
      )}
      <Link href="/inmobiliarias/pagina" className={`${linkButton} mt-4 block font-semibold`}>
        Personalizar mi página
      </Link>
      <Link href="/inmobiliarias/dominio" className={`${linkButton} mt-2 block font-semibold`}>
        {domain ? "Mi dominio" : "Usar mi propio dominio"}
      </Link>
      <Link href="/publicar" className={primary}>
        Publicar inmueble
      </Link>
      <Link href="/inmobiliarias/cargar" className={`${linkButton} mt-2 block font-semibold`}>
        Subir muchos desde Excel
      </Link>
      <div className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-3 font-semibold text-emerald-800">
        <Link href="/mis-inmuebles">Mis inmuebles</Link>
        <Link href="/perfil">Editar mis datos</Link>
      </div>
    </div>
  );
}

const input =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-900 outline-none transition focus:border-emerald-600";
const linkButton =
  "rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-center text-zinc-900 transition hover:bg-zinc-100";
const primary =
  "mt-4 block w-full rounded-xl bg-emerald-700 px-6 py-3.5 text-center font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60";

function Field({
  label,
  value,
  onChange,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-zinc-700">{label}</span>
      <input
        {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={input}
      />
    </label>
  );
}
