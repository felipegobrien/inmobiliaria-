import Link from "next/link";
import { formatPrice, type Plan } from "@inmo/shared";

const STEPS = [
  {
    t: "Crea tu cuenta gratis",
    d: "Solo necesitas tu nombre, un correo y una contraseña.",
  },
  {
    t: "Completa los datos",
    d: "Tipo de inmueble, precio, ubicación, habitaciones y baños.",
  },
  {
    t: "Sube tus fotos",
    d: "Con buena luz y de cada espacio: es lo primero que miran.",
  },
  {
    t: "Publica gratis o destácalo",
    d: "Tu inmueble queda visible y los interesados te contactan directo.",
  },
];

const FREE_ITEMS = [
  "Visible 30 días en Ercada",
  "Aparece en la búsqueda y en el mapa",
  "Los interesados te contactan directo",
];

function Check({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={`mt-0.5 h-4 w-4 shrink-0 ${className}`} aria-hidden="true">
      <path d="m5 12 5 5 9-10" />
    </svg>
  );
}

/** Presentación de "Publicar": se ve completa aunque no haya sesión. */
export function PublishIntro({
  loggedIn,
  checking,
  featured,
  onStart,
}: {
  loggedIn: boolean;
  /** Todavía no se sabe si hay sesión. */
  checking: boolean;
  featured?: Plan;
  /** Recibe el plan si lo eligió desde aquí. */
  onStart: (plan?: Plan) => void;
}) {
  const steps = loggedIn ? STEPS.slice(1) : STEPS;

  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-2xl bg-emerald-700 px-6 py-8 text-white shadow-md sm:px-10 sm:py-10">
        <p className="inline-block rounded-full bg-amber-300 px-3 py-1 text-sm font-bold text-zinc-900">
          Gratis por 30 días
        </p>
        <h1 className="mt-4 text-3xl font-bold leading-tight sm:text-4xl">
          Publica tu inmueble gratis
        </h1>
        <p className="mt-3 max-w-md text-emerald-50">
          Vende o arrienda tu casa, apartamento o local. No pagas por publicar
          ni te pedimos tarjeta.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            onClick={() => onStart()}
            disabled={checking}
            className="rounded-xl bg-amber-300 px-6 py-3.5 text-lg font-semibold text-zinc-900 transition hover:bg-amber-200"
          >
            Publicar gratis
          </button>
          {!loggedIn && !checking && (
            <Link
              href="/login?redirect=/publicar"
              className="rounded-xl px-4 py-3 text-center font-semibold text-white underline-offset-4 hover:underline"
            >
              Ya tengo cuenta
            </Link>
          )}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold text-zinc-900">Cómo publicar</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-2">
          {steps.map((s, i) => (
            <li key={s.t} className="flex gap-4 rounded-2xl bg-white p-5 shadow-sm">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white">
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold text-zinc-900">{s.t}</h3>
                <p className="mt-1 text-sm text-zinc-500">{s.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <h2 className="text-xl font-bold text-zinc-900">Cuánto cuesta</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col rounded-2xl border-2 border-emerald-700 bg-white p-6 shadow-sm">
            <h3 className="font-bold text-zinc-900">Publicación normal</h3>
            <p className="mt-1 text-3xl font-extrabold text-emerald-700">
              Gratis
            </p>
            <ul className="mt-4 mb-5 flex flex-col gap-2 text-sm text-zinc-700">
              {FREE_ITEMS.map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="text-emerald-700" />
                  {t}
                </li>
              ))}
            </ul>
            <button
              onClick={() => onStart()}
              disabled={checking}
              className="mt-auto rounded-lg bg-emerald-700 py-3 font-semibold text-white hover:bg-emerald-800"
            >
              Publicar gratis
            </button>
          </div>
          <div className="flex flex-col rounded-2xl bg-white p-6 shadow-sm">
            <h3 className="font-bold text-zinc-900">Destacado, si quieres</h3>
            <p className="mt-1 text-3xl font-extrabold text-zinc-900">
              {featured ? formatPrice(featured.price) : "Opcional"}
            </p>
            <ul className="mt-4 mb-5 flex flex-col gap-2 text-sm text-zinc-700">
              {[
                "Todo lo de la publicación normal",
                "Aparece antes que los normales",
                `Etiqueta "Destacado" por ${featured?.duration_days ?? 30} días`,
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="text-zinc-400" />
                  {t}
                </li>
              ))}
            </ul>
            {featured && (
              <button
                onClick={() => onStart(featured)}
                disabled={checking}
                className="mt-auto rounded-lg bg-amber-300 py-3 font-semibold text-zinc-900 hover:bg-amber-200"
              >
                Elegir Destacado
              </button>
            )}
          </div>
        </div>
      </section>

      <p className="text-center text-zinc-600">
        ¿Tienes una inmobiliaria?{" "}
        <Link
          href="/inmobiliarias"
          className="font-semibold text-emerald-800 underline-offset-4 hover:underline"
        >
          Regístrala gratis
        </Link>
      </p>
    </div>
  );
}
