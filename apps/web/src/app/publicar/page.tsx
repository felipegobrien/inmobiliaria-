"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getPlans,
  getProfile,
  isAgencyPromoActive,
  createProperty,
  uploadPropertyImage,
  formatPrice,
  type Plan,
} from "@inmo/shared";

const AGENCY_PLAN: Plan = {
  id: "destacado",
  name: "Inmobiliaria (gratis)",
  description: "Promo inmobiliaria: gratis y destacado.",
  price: 0,
  duration_days: 30,
  is_featured: true,
  sort: 0,
};
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Header } from "@/components/Header";
import { PublishIntro } from "@/components/PublishIntro";
import { PropertyForm, type CollectedProperty } from "@/components/PropertyForm";

// Orden: intro → formulario → plan → publicar (y pagar, si eligió Destacado)
type Step = "intro" | "form" | "plan";

export default function PublicarPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  const [plans, setPlans] = useState<Plan[]>([]);
  const [step, setStep] = useState<Step>("intro");
  const [collected, setCollected] = useState<CollectedProperty | null>(null);
  // Destacado, si lo eligió desde la primera pantalla.
  const [wanted, setWanted] = useState<Plan | null>(null);
  const [agencyPromo, setAgencyPromo] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Evita doble publicación (doble clic): el estado no se actualiza a tiempo
  // entre clics, así que usamos una bandera inmediata.
  const publishingRef = useRef(false);

  useEffect(() => {
    // Ocultamos el plan premium por ahora (se puede reactivar luego).
    getPlans(supabase)
      .then((all) => {
        const ps = all.filter((p) => p.id !== "premium");
        setPlans(ps);
        // Vuelve de crear cuenta con el plan ya elegido (?plan=destacado).
        const id = new URLSearchParams(window.location.search).get("plan");
        const plan = ps.find((p) => p.id === id && p.price > 0);
        if (user && plan) {
          setWanted(plan);
          setStep((s) => (s === "intro" ? "form" : s));
        }
      })
      .catch(console.error);
    // Inmobiliaria con promo activa: publica gratis y destacado (sin elegir plan).
    if (user) {
      getProfile(supabase, user.id)
        .then((p) => {
          if (
            p?.role === "inmobiliaria" &&
            isAgencyPromoActive(p.agency_promo_until)
          ) {
            setAgencyPromo(true);
          }
        })
        .catch(() => {});
    }
  }, [user]);

  // Al pulsar "Publicar" en el instructivo: si no hay sesión, pide crear cuenta
  // (y vuelve aquí); si ya hay sesión, pasa a llenar el formulario.
  const startPublishing = (plan?: Plan) => {
    if (!user) {
      const back = plan ? `/publicar?plan=${plan.id}` : "/publicar";
      router.push(`/registro?redirect=${encodeURIComponent(back)}`);
    } else {
      setWanted(plan ?? null);
      setStep("form");
    }
  };

  // Publica de verdad: sube fotos y crea el inmueble. Si el plan es de pago,
  // sale gratis de una vez y se destaca cuando Wompi confirme.
  const finalize = async (plan: Plan, data: CollectedProperty | null = collected) => {
    if (!data || !user) return;
    if (publishingRef.current) return; // ya se está publicando
    publishingRef.current = true;
    setPublishing(true);
    setError(null);
    try {
      const urls: string[] = [];
      for (const file of data.files) {
        const ext = file.name.split(".").pop() ?? "jpg";
        urls.push(await uploadPropertyImage(supabase, user.id, file, ext));
      }
      const now = new Date();
      const paid = plan.price > 0;
      const featured = plan.is_featured && !paid;
      const payload = {
        ...data.payload,
        plan: paid ? "estandar" : plan.id,
        featured,
        featured_at: featured ? now.toISOString() : null,
        expires_at: new Date(
          now.getTime() + plan.duration_days * 86400000,
        ).toISOString(),
      };
      const id = await createProperty(
        supabase,
        user.id,
        payload,
        urls,
        data.amenityIds,
      );
      router.push(paid ? `/pagar/${id}` : `/inmueble/${id}`);
    } catch (err: any) {
      setError(err?.message ?? "No se pudo publicar. Intenta de nuevo.");
      setPublishing(false);
      publishingRef.current = false; // permite reintentar tras un error
    }
  };

  // Cuando el formulario entrega los datos: si es inmobiliaria con promo,
  // publica directo; si no, pasa a elegir plan.
  const handleCollected = (data: CollectedProperty) => {
    setCollected(data);
    if (agencyPromo) {
      finalize(AGENCY_PLAN, data);
    } else if (wanted) {
      finalize(wanted, data);
    } else {
      setStep("plan");
    }
  };

  return (
    <div className="min-h-full bg-zinc-50 dark:bg-black">
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-8">
        {step === "intro" && (
          <PublishIntro
            loggedIn={!!user}
            checking={loading}
            featured={plans.find((p) => p.id === "destacado")}
            onStart={startPublishing}
          />
        )}

        {step === "form" && user && (
          <>
            <h1 className="mb-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              Datos del inmueble
            </h1>
            <p className="mb-6 text-zinc-500">
              {wanted && !agencyPromo
                ? "Completa la información y las fotos. Al final pagas para destacarlo."
                : "Completa la información y las fotos. Al final eliges cómo publicar."}
            </p>
            <PropertyForm
              userId={user.id}
              collectMode
              onCollect={handleCollected}
              submitLabel={
                agencyPromo
                  ? "Publicar (gratis)"
                  : wanted
                    ? `Publicar y pagar ${formatPrice(wanted.price)}`
                    : "Continuar a elegir plan"
              }
            />
            {publishing && (
              <p className="mt-4 text-center text-sm text-zinc-500">
                Publicando…
              </p>
            )}
            {error && (
              <p className="mt-4 text-center text-sm text-red-600">{error}</p>
            )}
          </>
        )}

        {step === "plan" && (
          <>
            <button
              onClick={() => setStep("form")}
              className="mb-3 text-sm text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            >
              ← Volver a los datos
            </button>
            <h1 className="mb-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
              Elige cómo publicar
            </h1>
            <p className="mb-6 text-zinc-500">
              Selecciona un plan para publicar tu inmueble.
            </p>
            <div className="flex flex-col gap-4">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-2xl p-6 shadow-sm ${
                    p.id === "premium"
                      ? "bg-[#26282c] text-[#f4d67c]"
                      : p.is_featured
                        ? "bg-emerald-700 text-white"
                        : "bg-white text-zinc-900"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">
                      {p.is_featured ? "⭐" : "✓"}
                    </span>
                    <h2 className="text-lg font-bold">
                      {p.name}
                    </h2>
                  </div>
                  <p
                    className="mt-2 text-2xl font-extrabold"
                  >
                    {p.price === 0 ? "Gratis" : formatPrice(p.price)}
                  </p>
                  <p className="text-sm">
                    por {p.duration_days} días
                  </p>
                  {p.description && (
                    <p className="mt-2 text-sm">{p.description}</p>
                  )}
                  <button
                    onClick={() => finalize(p)}
                    disabled={publishing}
                    className={`mt-4 w-full rounded-lg py-3 font-semibold disabled:opacity-50 ${
                      p.is_featured
                        ? "bg-amber-300 text-zinc-900 hover:bg-amber-200"
                        : "bg-emerald-700 text-white hover:bg-emerald-800"
                    }`}
                  >
                    {publishing
                      ? "Publicando…"
                      : p.price === 0
                        ? "Publicar gratis"
                        : `Publicar y pagar ${p.name}`}
                  </button>
                </div>
              ))}
            </div>
            {publishing && (
              <p className="mt-4 text-center text-sm text-zinc-500">
                Publicando…
              </p>
            )}
            {error && (
              <p className="mt-4 text-center text-sm text-red-600">{error}</p>
            )}
          </>
        )}

      </main>
    </div>
  );
}
