"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { formatPrice } from "@inmo/shared";
import { useAuth } from "@/lib/auth";
import {
  payApi,
  tokenizeCard,
  type PayConfig,
  type PayMethod,
  type PayState,
} from "@/lib/payments";

const LABELS: Record<PayMethod, { name: string; hint: string }> = {
  BANCOLOMBIA_QR: { name: "Código QR", hint: "" },
  BANCOLOMBIA_TRANSFER: {
    name: "Bancolombia",
    hint: "Entras a tu cuenta y apruebas el pago",
  },
  PSE: { name: "PSE", hint: "Débito desde cualquier banco" },
  CARD: { name: "Tarjeta", hint: "Crédito o débito" },
};

const FAILED = ["DECLINED", "VOIDED", "ERROR"];
const input =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-zinc-900 outline-none focus:border-emerald-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";
const primary =
  "w-full rounded-lg bg-emerald-700 py-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50";

const message = (e: unknown) =>
  e instanceof Error ? e.message : "No se pudo procesar el pago.";

/** Descarga el QR como PNG: los bancos no aceptan imágenes SVG. */
async function saveQr(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1000;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 1000, 1000);
  ctx.drawImage(img, 60, 60, 880, 880);
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "qr-ercada.png";
  a.click();
}

export function Checkout({
  propertyId,
  reference,
}: {
  propertyId: string;
  reference?: string;
}) {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [cfg, setCfg] = useState<PayConfig | null>(null);
  const [method, setMethod] = useState<PayMethod | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pay, setPay] = useState<PayState | null>(
    reference
      ? { reference, status: "PENDING", bankUrl: null, qrImage: null }
      : null,
  );
  // Al volver del banco no hay que enviarlo otra vez allá.
  const [paidMethod, setPaidMethod] = useState<PayMethod | null>(null);

  useEffect(() => {
    if (!userId) return;
    payApi<PayConfig>("config").then(setCfg, (e) => setError(message(e)));
  }, [userId]);

  // Mientras el pago esté pendiente, pregunta cómo va.
  const ref = pay?.reference;
  const pending = pay?.status === "PENDING";
  useEffect(() => {
    if (!userId || !ref || !pending) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const check = async () => {
      try {
        const s = await payApi<Omit<PayState, "reference">>("status", {
          reference: ref,
        });
        if (stop) return;
        const toBank =
          paidMethod === "PSE" || paidMethod === "BANCOLOMBIA_TRANSFER";
        if (toBank && s.bankUrl && s.status === "PENDING") {
          window.location.href = s.bankUrl;
          return;
        }
        setPay((p) => ({
          reference: ref,
          ...s,
          qrImage: s.qrImage ?? p?.qrImage ?? null,
        }));
      } catch {
        /* falla de red: se reintenta */
      }
      const wait = Date.now() - started < 60_000 ? 2500 : 8000;
      if (!stop) timer = setTimeout(check, wait);
    };
    timer = setTimeout(check, 1200);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [userId, ref, pending, paidMethod]);

  const start = async (m: PayMethod, extra: Record<string, unknown> = {}) => {
    setBusy(true);
    setError(null);
    try {
      const p = await payApi<PayState>("create", {
        propertyId,
        method: m,
        accepted,
        ...extra,
      });
      setPaidMethod(m);
      setPay(p);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const retry = () => {
    setPay(null);
    setPaidMethod(null);
    setMethod(null);
    setError(null);
    window.history.replaceState(null, "", `/pagar/${propertyId}`);
  };

  if (loading) return <Note>Cargando…</Note>;

  if (!user) {
    return (
      <Card>
        <h1 className="text-xl font-bold">
          {reference ? "Estamos confirmando tu pago" : "Inicia sesión para pagar"}
        </h1>
        <p className="text-zinc-500">
          {reference
            ? "Si pagaste desde la app, vuelve a ella para ver el resultado."
            : "Usa la misma cuenta con la que publicaste el inmueble."}
        </p>
        <Link
          href={`/login?redirect=${encodeURIComponent(`/pagar/${propertyId}`)}`}
          className={`${primary} text-center`}
        >
          Ingresar
        </Link>
      </Card>
    );
  }

  if (pay?.status === "APPROVED") {
    return (
      <Card>
        <h1 className="text-2xl font-bold">¡Pago aprobado!</h1>
        <p className="text-zinc-500">Tu inmueble ya está destacado en Ercada.</p>
        <Link
          href={`/inmueble/${propertyId}`}
          className={`${primary} text-center`}
        >
          Ver mi inmueble
        </Link>
      </Card>
    );
  }

  if (pay && FAILED.includes(pay.status)) {
    return (
      <Card>
        <h1 className="text-2xl font-bold">El pago no se completó</h1>
        <p className="text-zinc-500">
          Tu inmueble sigue publicado gratis. Puedes intentar otra vez o usar
          otro medio de pago.
        </p>
        <button onClick={retry} className={primary}>
          Intentar de nuevo
        </button>
      </Card>
    );
  }

  if (pay) {
    const qr = paidMethod === "BANCOLOMBIA_QR";
    return (
      <Card>
        <h1 className="text-xl font-bold">
          {qr
            ? "Escanea y paga"
            : paidMethod && paidMethod !== "CARD"
              ? "Abriendo tu banco…"
              : "Confirmando tu pago…"}
        </h1>
        {qr && !pay.qrImage && <Note>Generando tu código QR…</Note>}
        {qr && pay.qrImage && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pay.qrImage}
              alt="Código QR para pagar"
              className="mx-auto w-full max-w-md bg-white p-2"
            />
            {cfg && (
              <p className="text-center text-2xl font-extrabold">
                {formatPrice(cfg.price)}
              </p>
            )}
            <p className="text-sm text-zinc-500">
              Ábrelo con la app de tu banco. Si estás en el celular, guarda la
              imagen y súbela desde la opción de pagar con QR.
            </p>
            <button
              onClick={() =>
                saveQr(pay.qrImage!).catch(() =>
                  setError("No se pudo guardar. Toma una captura de pantalla."),
                )
              }
              className="rounded-lg border border-emerald-700 py-3 text-center font-semibold text-emerald-800 dark:text-emerald-400"
            >
              Guardar QR
            </button>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </>
        )}
        <p className="text-sm text-zinc-500">
          Esta página se actualiza sola cuando se confirme el pago.
        </p>
        <button onClick={retry} className="py-1 text-sm text-zinc-500 underline">
          Usar otro medio de pago
        </button>
      </Card>
    );
  }

  if (!cfg) {
    return error ? (
      <Card>
        <h1 className="text-xl font-bold">No se puede pagar ahora</h1>
        <p className="text-zinc-500">{error}</p>
        <p className="text-zinc-500">
          Tu inmueble sigue publicado gratis y puedes destacarlo después.
        </p>
        <Link
          href="/mis-inmuebles"
          className={`${primary} text-center`}
        >
          Ver mis inmuebles
        </Link>
      </Card>
    ) : (
      <Note>Preparando el pago…</Note>
    );
  }

  const others = cfg.methods.filter((m) => m !== "BANCOLOMBIA_QR");
  const disabled = busy || !accepted;

  return (
    <div className="flex flex-col gap-5 text-zinc-900 dark:text-zinc-50">
      <div>
        <h1 className="text-2xl font-bold">Destaca tu inmueble</h1>
        <p className="text-zinc-500">
          Aparece de primero durante 30 días. Pago único de{" "}
          <strong className="text-zinc-900 dark:text-zinc-50">
            {formatPrice(cfg.price)}
          </strong>
          .
        </p>
      </div>

      {cfg.test && (
        <p className="rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">
          Modo de pruebas: no se cobra dinero real.
        </p>
      )}

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700"
        />
        <span>
          Acepto los{" "}
          <a href={cfg.terms} target="_blank" rel="noreferrer" className="underline">
            términos de Wompi
          </a>{" "}
          y el{" "}
          <a href={cfg.dataTerms} target="_blank" rel="noreferrer" className="underline">
            tratamiento de mis datos personales
          </a>
          .
        </span>
      </label>

      {cfg.methods.includes("BANCOLOMBIA_QR") && (
        <section className="flex flex-col gap-3 rounded-2xl bg-emerald-700 p-6 text-white shadow-sm">
          <span className="self-start rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-zinc-900">
            Recomendado
          </span>
          <h2 className="text-xl font-bold">Paga con código QR</h2>
          <p className="text-sm">
            Escanéalo con la app de tu banco. No tienes que escribir datos.
          </p>
          <button
            disabled={disabled}
            onClick={() => start("BANCOLOMBIA_QR")}
            className="rounded-lg bg-amber-300 py-3 font-semibold text-zinc-900 hover:bg-amber-200 disabled:opacity-60"
          >
            {busy && !method ? "Generando…" : "Generar QR"}
          </button>
        </section>
      )}

      {others.length > 0 && (
        <h2 className="font-semibold text-zinc-600 dark:text-zinc-400">
          Otros medios de pago
        </h2>
      )}
      {others.map((m) => (
        <section
          key={m}
          className="rounded-2xl bg-white shadow-sm dark:bg-zinc-900"
        >
          <button
            onClick={() => setMethod(method === m ? null : m)}
            aria-expanded={method === m}
            className="flex w-full items-center justify-between gap-3 p-4 text-left"
          >
            <span>
              <span className="block font-semibold">{LABELS[m].name}</span>
              <span className="text-sm text-zinc-500">{LABELS[m].hint}</span>
            </span>
            <span aria-hidden className="text-zinc-400">
              {method === m ? "−" : "+"}
            </span>
          </button>
          {method === m && (
            <div className="px-4 pb-4">
              {m === "BANCOLOMBIA_TRANSFER" && (
                <button
                  disabled={disabled}
                  onClick={() => start(m)}
                  className={primary}
                >
                  {busy ? "Conectando…" : "Pagar con Bancolombia"}
                </button>
              )}
              {m === "PSE" && (
                <PseForm
                  banks={cfg.banks}
                  disabled={disabled}
                  onPay={(extra) => start(m, extra)}
                />
              )}
              {m === "CARD" && (
                <CardForm
                  cfg={cfg}
                  disabled={disabled}
                  onError={setError}
                  onPay={(extra) => start(m, extra)}
                />
              )}
            </div>
          )}
        </section>
      ))}

      {!accepted && (
        <p className="text-center text-sm text-zinc-500">
          Acepta los términos para poder pagar.
        </p>
      )}
      {error && (
        <p role="alert" className="text-center text-sm text-red-600">
          {error}
        </p>
      )}
      <Link
        href={`/inmueble/${propertyId}`}
        className="text-center text-sm text-zinc-500 underline"
      >
        Ahora no, dejarlo gratis
      </Link>
    </div>
  );
}

function PseForm({
  banks,
  disabled,
  onPay,
}: {
  banks: PayConfig["banks"];
  disabled: boolean;
  onPay: (extra: Record<string, unknown>) => void;
}) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    onPay({
      fullName: f.fullName,
      phone: f.phone,
      pse: { bank: f.bank, docType: f.docType, docNumber: f.docNumber },
    });
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <select name="bank" required defaultValue="" aria-label="Banco" className={input}>
        <option value="" disabled>
          Elige tu banco
        </option>
        {banks
          .filter((b) => b.code !== "0")
          .map((b) => (
            <option key={b.code} value={b.code}>
              {b.name}
            </option>
          ))}
      </select>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <select name="docType" aria-label="Tipo de documento" className={input}>
          <option value="CC">Cédula</option>
          <option value="CE">C. extranjería</option>
          <option value="NIT">NIT</option>
        </select>
        <input
          name="docNumber"
          required
          pattern="[0-9A-Za-z]{4,15}"
          title="Sin puntos ni espacios"
          placeholder="Número de documento"
          className={input}
        />
      </div>
      <input
        name="fullName"
        required
        autoComplete="name"
        placeholder="Nombre completo"
        className={input}
      />
      <input
        name="phone"
        required
        type="tel"
        pattern="[0-9]{10}"
        title="Celular de 10 dígitos"
        autoComplete="tel-national"
        placeholder="Celular"
        className={input}
      />
      <button disabled={disabled} className={primary}>
        Pagar con PSE
      </button>
    </form>
  );
}

function CardForm({
  cfg,
  disabled,
  onError,
  onPay,
}: {
  cfg: PayConfig;
  disabled: boolean;
  onError: (m: string | null) => void;
  onPay: (extra: Record<string, unknown>) => void;
}) {
  const [checking, setChecking] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    onError(null);
    setChecking(true);
    try {
      const cardToken = await tokenizeCard(cfg, {
        number: get("number"),
        holder: get("holder"),
        expiry: get("expiry"),
        cvc: get("cvc"),
      });
      onPay({ cardToken, installments: Number(get("installments")) });
    } catch (err) {
      onError(message(err));
    } finally {
      setChecking(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <input name="number" required inputMode="numeric" autoComplete="cc-number"
        pattern="[0-9 ]{13,23}" title="Número de la tarjeta"
        placeholder="Número de la tarjeta" className={input} />
      <input name="holder" required minLength={5} autoComplete="cc-name"
        placeholder="Nombre como aparece en la tarjeta" className={input} />
      <div className="grid grid-cols-3 gap-3">
        <input name="expiry" required inputMode="text" autoComplete="cc-exp"
          pattern="(0[1-9]|1[0-2])/[0-9]{2}" title="Mes y año, por ejemplo 08/29"
          placeholder="MM/AA" className={input} />
        <input name="cvc" required inputMode="numeric" autoComplete="cc-csc"
          pattern="[0-9]{3,4}" title="3 o 4 dígitos" placeholder="CVC" className={input} />
        <select name="installments" aria-label="Cuotas" className={input}>
          {[1, 2, 3, 6, 12].map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? "cuota" : "cuotas"}
            </option>
          ))}
        </select>
      </div>
      <button disabled={disabled || checking} className={primary}>
        Pagar con tarjeta
      </button>
    </form>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl bg-white p-6 text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-zinc-50">
      {children}
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-zinc-500">{children}</p>;
}
