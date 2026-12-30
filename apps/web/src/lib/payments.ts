import { supabase } from "./supabase";

export type PayMethod =
  | "BANCOLOMBIA_QR"
  | "BANCOLOMBIA_TRANSFER"
  | "PSE"
  | "CARD";

export type PayConfig = {
  test: boolean;
  apiUrl: string;
  publicKey: string;
  price: number;
  methods: PayMethod[];
  banks: { code: string; name: string }[];
  terms: string;
  dataTerms: string;
};

export type PayState = {
  reference: string;
  status: string;
  bankUrl: string | null;
  qrImage: string | null;
};

/** Llama al servidor de pagos y devuelve su mensaje si algo falla. */
export async function payApi<T>(
  action: "config" | "create" | "status",
  body: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await supabase.functions.invoke("wompi", {
    body: { action, ...body },
  });
  if (error) {
    const res = (error as { context?: unknown }).context;
    const detail =
      res instanceof Response ? await res.json().catch(() => null) : null;
    throw new Error(
      detail?.error ?? "Los pagos en línea no están disponibles en este momento.",
    );
  }
  return data as T;
}

export type CardData = {
  number: string;
  holder: string;
  expiry: string; // MM/AA
  cvc: string;
};

/** La tarjeta va directo a Wompi: nunca pasa por el servidor de Ercada. */
export async function tokenizeCard(cfg: PayConfig, c: CardData) {
  const [month = "", year = ""] = c.expiry.split("/");
  const res = await fetch(`${cfg.apiUrl}/tokens/cards`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.publicKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      number: c.number.replace(/\D/g, ""),
      cvc: c.cvc,
      exp_month: month.trim().padStart(2, "0"),
      exp_year: year.trim().slice(-2),
      card_holder: c.holder.trim(),
    }),
  });
  const j = await res.json().catch(() => null);
  if (!res.ok || !j?.data?.id) throw new Error("Revisa los datos de la tarjeta.");
  return j.data.id as string;
}
