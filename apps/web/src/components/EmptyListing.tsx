import Link from "next/link";

/** Aviso cuando una ciudad, tipo o barrio todavía no tiene inmuebles. */
export function EmptyListing({
  what,
  place,
  other,
}: {
  /** Ej: "inmuebles en venta" */
  what: string;
  place: string;
  /** Enlace a la otra operación en la misma ciudad. */
  other: { href: string; label: string };
}) {
  return (
    <section className="mt-8 rounded-2xl border border-zinc-200 bg-white px-6 py-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
        Aún no hay {what} en {place}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-zinc-500">
        ¿Tienes uno? Publícalo gratis y será el primero que vean quienes buscan
        en {place}.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/publicar"
          className="rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800"
        >
          Publicar gratis
        </Link>
        <Link
          href={other.href}
          className="rounded-xl border border-zinc-300 px-5 py-3 font-semibold text-zinc-700 hover:border-emerald-700 dark:border-zinc-700 dark:text-zinc-300"
        >
          {other.label}
        </Link>
      </div>
    </section>
  );
}
