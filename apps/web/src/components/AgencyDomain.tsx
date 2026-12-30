"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

type DnsRecord = { type: string; name: string; value: string; ok: boolean };
type Domain =
  | { domain: null }
  | { domain: string; status: "pendiente" | "activo"; records: DnsRecord[] };

const PATH = "/inmobiliarias/dominio";
const GENERIC = "No pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.";
const button =
  "rounded-xl bg-emerald-700 px-6 py-3.5 font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60";
const outline =
  "rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-center text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100 disabled:opacity-60";

async function call(body: Record<string, unknown>): Promise<Domain> {
  const { data, error } = await supabase.functions.invoke("dominios", { body });
  if (!error) return data as Domain;
  let message = GENERIC;
  try {
    const r = await (error as { context?: Response }).context?.json();
    if (typeof r?.error === "string") message = r.error;
  } catch {
    /* sin detalle del servidor */
  }
  throw new Error(message);
}

/** La inmobiliaria conecta su propio dominio, paso a paso. */
export function AgencyDomain() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [data, setData] = useState<Domain | null>(null);
  const [isAgency, setIsAgency] = useState(true);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "check" | "remove">("");
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!loading && !userId) {
      router.replace(`/login?redirect=${encodeURIComponent(PATH)}`);
    }
  }, [loading, userId, router]);

  const load = useCallback(async () => {
    if (!userId) return;
    setError(null);
    try {
      const p = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();
      if (p.error) throw new Error(GENERIC);
      if (p.data?.role !== "inmobiliaria") {
        setIsAgency(false);
        return;
      }
      setData(await call({ action: "status" }));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const pending = data?.domain != null && data.status === "pendiente";

  // Mientras la persona espera aquí, se revisa solo cada 30 segundos.
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => {
      if (document.hidden) return;
      call({ action: "status" }).then(setData, () => {});
    }, 30_000);
    return () => clearInterval(t);
  }, [pending]);

  const run = async (kind: "save" | "check" | "remove", body: Record<string, unknown>) => {
    setBusy(kind);
    setError(null);
    setChecked(false);
    try {
      setData(await call(body));
      if (kind === "check") setChecked(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const remove = () => {
    if (
      confirm(
        "¿Quitar el dominio? Tu página volverá a su enlace de Ercada y tu dominio dejará de mostrarla.",
      )
    ) {
      void run("remove", { action: "remove" });
    }
  };

  const alert = error && (
    <p role="alert" className="mt-4 text-sm font-medium text-red-600">
      {error}
    </p>
  );

  if (!isAgency) {
    return (
      <Card title="Esta pantalla es para inmobiliarias">
        <p className="mt-2 text-zinc-600">
          Registra tu inmobiliaria gratis. Cuando la activemos podrás conectar tu
          dominio aquí.
        </p>
        <Link href="/inmobiliarias" className={`${outline} mt-5 inline-block`}>
          Registrar mi inmobiliaria
        </Link>
      </Card>
    );
  }
  if (!data) {
    return error ? (
      <Card title="No pudimos cargar tu dominio">
        {alert}
        <button onClick={() => void load()} className={`${outline} mt-5`}>
          Reintentar
        </button>
      </Card>
    ) : (
      <p className="p-10 text-center text-zinc-500">Cargando…</p>
    );
  }

  if (data.domain === null) {
    return (
      <Card title="Conecta tu dominio">
        <p className="mt-2 text-zinc-600">
          Si ya compraste un dominio, tu página puede salir ahí en vez del enlace
          de Ercada.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run("save", { action: "save", domain: input });
          }}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="Tu dominio"
            placeholder="miinmobiliaria.com"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="url"
            maxLength={120}
            className="min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-3 text-zinc-900 outline-none focus:border-emerald-600"
          />
          <button type="submit" disabled={!input.trim() || !!busy} className={button}>
            {busy ? "Conectando…" : "Continuar"}
          </button>
        </form>
        {alert}
        <p className="mt-5 text-sm text-zinc-500">
          ¿Ya tienes una página en ese dominio? Para no perderla, conecta uno
          como inmuebles.miinmobiliaria.com.
        </p>
      </Card>
    );
  }

  if (data.status === "activo") {
    const missing = data.records.filter((r) => !r.ok);
    return (
      <Card title="Tu dominio ya funciona">
        <a
          href={`https://${data.domain}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 block break-all text-xl font-semibold text-emerald-800 hover:underline"
        >
          {data.domain}
        </a>
        <p className="mt-2 text-zinc-600">
          Es el enlace que ahora ven tus clientes. El de Ercada también sigue
          funcionando.
        </p>
        {missing.length > 0 && (
          <div className="mt-5">
            <p className="text-zinc-700">
              Para que también abra con www, agrega este registro:
            </p>
            <Records records={missing} />
          </div>
        )}
        {alert}
        <button onClick={remove} disabled={!!busy} className={`${outline} mt-6`}>
          {busy === "remove" ? "Quitando…" : "Quitar dominio"}
        </button>
      </Card>
    );
  }

  return (
    <Card title={`Conecta ${data.domain}`}>
      <ol className="mt-4 flex list-decimal flex-col gap-3 pl-5 text-zinc-700">
        <li>
          Entra a la página donde compraste el dominio y busca <b>DNS</b> o{" "}
          <b>Zona DNS</b>.
        </li>
        <li>
          Agrega estos registros tal como están. Si ya hay uno de tipo A, AAAA o
          CNAME con el mismo nombre, bórralo o cámbialo por este.
        </li>
      </ol>
      <Records records={data.records} />
      <p className="mt-4 text-sm text-zinc-500">
        No toques los registros MX: son los de tu correo.
      </p>
      <p className="mt-5 text-zinc-700">
        Suele tardar unos minutos, a veces unas horas. Puedes cerrar esta página:
        lo revisamos solos y te avisamos por correo cuando funcione.
      </p>
      {alert}
      {checked && !error && (
        <p role="status" className="mt-4 text-sm font-medium text-amber-800">
          Todavía no vemos los registros. Si ya los agregaste, espera unos minutos.
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          onClick={() => void run("check", { action: "status" })}
          disabled={!!busy}
          className={button}
        >
          {busy === "check" ? "Revisando…" : "Revisar ahora"}
        </button>
        <button onClick={remove} disabled={!!busy} className={outline}>
          Usar otro dominio
        </button>
      </div>
    </Card>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm sm:p-8">
      <h1 className="break-words text-2xl font-bold text-zinc-900">{title}</h1>
      {children}
    </div>
  );
}

function Records({ records }: { records: DnsRecord[] }) {
  return (
    <ul className="mt-4 flex flex-col gap-3">
      {records.map((r) => (
        <li key={r.type + r.name} className="rounded-xl border border-zinc-200 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold text-zinc-900">Tipo {r.type}</span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${r.ok ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}
            >
              {r.ok ? "Listo" : "Falta"}
            </span>
          </div>
          <Copyable label="Nombre" value={r.name} />
          <Copyable label="Valor" value={r.value} />
        </li>
      ))}
    </ul>
  );
}

function Copyable({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 flex items-center gap-3">
      <span className="w-16 shrink-0 text-sm text-zinc-500">{label}</span>
      <code className="min-w-0 flex-1 break-all text-zinc-900">{value}</code>
      <button
        type="button"
        aria-label={`Copiar ${label.toLowerCase()} ${value}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* sin permiso para copiar: el valor queda a la vista */
          }
        }}
        className={outline}
      >
        {copied ? "¡Copiado!" : "Copiar"}
      </button>
    </div>
  );
}
