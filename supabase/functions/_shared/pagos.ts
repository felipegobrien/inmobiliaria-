// Lógica de pagos con Wompi, separada de Supabase para poder probarla.

export type Env = {
  env: string; // sandbox | prod
  publicKey: string;
  privateKey: string;
  integrity: string;
  events: string;
  siteUrl: string;
};

export type Payment = {
  reference: string;
  user_id: string;
  wompi_id: string | null;
  status: string;
};

export type Db = {
  property(id: string): Promise<{ id: string; owner_id: string } | null>;
  plan(id: string): Promise<{ id: string; price: number } | null>;
  profile(id: string): Promise<{ full_name: string | null; phone: string | null } | null>;
  recentPayments(userId: string): Promise<number>; // última hora
  createPayment(p: Record<string, unknown>): Promise<void>;
  setPayment(reference: string, fields: Record<string, unknown>): Promise<void>;
  payment(reference: string): Promise<Payment | null>;
  stalePayments(): Promise<Payment[]>; // pendientes sin revisar hace unos minutos
  apply(tx: Tx): Promise<string>;
};

type Tx = {
  id: string;
  reference: string;
  status: string;
  amount_in_cents: number;
  currency: string;
  payment_method?: { extra?: Record<string, string> };
};

// deno-lint-ignore no-explicit-any
type Body = any;

export class PayError extends Error {}

// El QR va primero: es el medio que el portal prefiere.
const METHODS = ['BANCOLOMBIA_QR', 'BANCOLOMBIA_TRANSFER', 'PSE', 'CARD'];
const PLAN = 'destacado';

const base = (e: Env) =>
  e.env === 'prod' ? 'https://production.wompi.co/v1' : 'https://sandbox.wompi.co/v1';

export async function sha256hex(s: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function assertConfigured(e: Env) {
  if (!e.publicKey || !e.privateKey || !e.integrity) {
    throw new PayError('Los pagos en línea todavía no están activos.');
  }
  // Evita cobrar de verdad con llaves de prueba o al revés.
  const mark = e.env === 'prod' ? '_prod_' : '_test_';
  if (!e.publicKey.includes(mark) || !e.privateKey.includes(mark)) {
    throw new PayError('Las llaves de Wompi no corresponden al modo configurado.');
  }
}

async function wompi(e: Env, f: typeof fetch, path: string, key: string, body?: unknown) {
  const r = await f(`${base(e)}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.data) {
    const m = j?.error?.messages;
    const detail = m ? Object.values(m).flat(2).filter((x) => typeof x === 'string').join(' ') : '';
    console.error('wompi', path.split('/')[1], r.status, j?.error?.type ?? '');
    throw new PayError(detail || 'Wompi no respondió. Intenta de nuevo.');
  }
  return j.data;
}

/** Lo que la pantalla necesita antes de pagar. */
export async function config(e: Env, f: typeof fetch, db: Db) {
  assertConfigured(e);
  const [m, banks, plan] = await Promise.all([
    wompi(e, f, `/merchants/${e.publicKey}`, e.publicKey),
    wompi(e, f, '/pse/financial_institutions', e.publicKey).catch(() => []),
    db.plan(PLAN),
  ]);
  const accepted: string[] = m.accepted_payment_methods ?? [];
  return {
    test: e.env !== 'prod',
    apiUrl: base(e),
    publicKey: e.publicKey,
    price: Number(plan?.price ?? 0),
    methods: METHODS.filter((x) => !accepted.length || accepted.includes(x))
      .filter((x) => x !== 'PSE' || banks.length),
    banks: banks.map((b: Body) => ({
      code: String(b.financial_institution_code),
      name: b.financial_institution_name,
    })),
    terms: m.presigned_acceptance?.permalink ?? '',
    dataTerms: m.presigned_personal_data_auth?.permalink ?? '',
  };
}

function paymentMethod(e: Env, b: Body, redirect: string) {
  const payment_description = 'Inmueble destacado en Ercada';
  switch (b.method) {
    case 'CARD':
      if (!b.cardToken) throw new PayError('Revisa los datos de la tarjeta.');
      return {
        type: 'CARD',
        token: String(b.cardToken),
        installments: Math.min(36, Math.max(1, Math.trunc(Number(b.installments)) || 1)),
      };
    case 'PSE': {
      const p = b.pse ?? {};
      if (!p.bank || !p.docType || !/^[0-9A-Za-z]{4,15}$/.test(String(p.docNumber ?? ''))) {
        throw new PayError('Elige tu banco y escribe tu documento.');
      }
      return {
        type: 'PSE',
        user_type: p.docType === 'NIT' ? 1 : 0,
        user_legal_id_type: String(p.docType),
        user_legal_id: String(p.docNumber),
        financial_institution_code: String(p.bank),
        payment_description,
      };
    }
    case 'BANCOLOMBIA_TRANSFER':
      return { type: 'BANCOLOMBIA_TRANSFER', user_type: 'PERSON', payment_description, ecommerce_url: redirect };
    case 'BANCOLOMBIA_QR':
      return {
        type: 'BANCOLOMBIA_QR',
        payment_description,
        ...(e.env === 'prod' ? {} : { sandbox_status: 'APPROVED' }),
      };
  }
  throw new PayError('Elige un medio de pago.');
}

export async function create(
  e: Env, f: typeof fetch, db: Db, user: { id: string; email: string }, b: Body,
) {
  assertConfigured(e);
  if (b.accepted !== true) throw new PayError('Debes aceptar los términos de Wompi.');
  const property = await db.property(String(b.propertyId ?? ''));
  if (!property || property.owner_id !== user.id) throw new PayError('No encontramos ese inmueble en tu cuenta.');
  const plan = await db.plan(PLAN);
  if (!plan || !(Number(plan.price) > 0)) throw new PayError('Ese plan no está disponible.');
  if ((await db.recentPayments(user.id)) >= 10) {
    throw new PayError('Hiciste muchos intentos. Espera una hora y vuelve a intentar.');
  }

  const reference = `ERC-${crypto.randomUUID()}`;
  const redirect = `${e.siteUrl}/pagar/${property.id}?ref=${reference}`;
  const method = paymentMethod(e, b, redirect);

  const profile = await db.profile(user.id);
  const fullName = String(b.fullName || profile?.full_name || '').trim();
  const phone = String(b.phone || profile?.phone || '').replace(/\D/g, '').slice(-10);
  if (b.method === 'PSE' && (!fullName || phone.length !== 10)) {
    throw new PayError('Escribe tu nombre y tu celular de 10 dígitos.');
  }

  // El precio sale de la base de datos, nunca de la pantalla.
  const cents = Number(plan.price) * 100;
  const merchant = await wompi(e, f, `/merchants/${e.publicKey}`, e.publicKey);
  await db.createPayment({
    user_id: user.id, property_id: property.id, plan_id: plan.id,
    amount: plan.price, reference, method: b.method,
  });
  let tx: Tx;
  try {
    tx = await wompi(e, f, '/transactions', e.privateKey, {
      acceptance_token: merchant.presigned_acceptance?.acceptance_token,
      accept_personal_auth: merchant.presigned_personal_data_auth?.acceptance_token,
      amount_in_cents: cents,
      currency: 'COP',
      signature: await sha256hex(`${reference}${cents}COP${e.integrity}`),
      customer_email: user.email,
      reference,
      redirect_url: redirect,
      payment_method: method,
      ...(fullName && phone.length === 10
        ? { customer_data: { full_name: fullName, phone_number: `57${phone}` } }
        : {}),
    });
  } catch (err) {
    await db.setPayment(reference, { status: 'ERROR' });
    throw err;
  }
  await db.setPayment(reference, { wompi_id: tx.id });
  return { reference, ...(await settle(db, tx)) };
}

/** Wompi entrega el QR en base64, normalmente SVG. Aquí queda con su tipo. */
export function qrDataUri(s?: string): string | null {
  if (!s) return null;
  if (s.startsWith('data:')) return s;
  return `data:image/${s.startsWith('iVBOR') ? 'png' : 'svg+xml'};base64,${s}`;
}

/** Guarda el estado y devuelve lo que la pantalla necesita para seguir. */
async function settle(db: Db, tx: Tx) {
  const applied = await db.apply(tx);
  const extra = tx.payment_method?.extra ?? {};
  return {
    status: applied === 'MISMATCH' || applied === 'NOT_FOUND' ? 'ERROR' : applied,
    bankUrl: extra.async_payment_url ?? null,
    qrImage: qrDataUri(extra.qr_image),
  };
}

export async function status(e: Env, f: typeof fetch, db: Db, user: { id: string }, b: Body) {
  assertConfigured(e);
  const pay = await db.payment(String(b.reference ?? ''));
  if (!pay || pay.user_id !== user.id) throw new PayError('No encontramos ese pago.');
  if (!pay.wompi_id || pay.status === 'APPROVED') {
    return { status: pay.status, bankUrl: null, qrImage: null };
  }
  const tx: Tx = await wompi(e, f, `/transactions/${encodeURIComponent(pay.wompi_id)}`, e.privateKey);
  if (tx.reference !== pay.reference) throw new PayError('No encontramos ese pago.');
  return settle(db, tx);
}

/**
 * Revisa los pagos pendientes de quienes cerraron la página antes de confirmar.
 * La llama la base de datos cada 5 minutos; no devuelve datos de nadie.
 */
export async function sync(e: Env, f: typeof fetch, db: Db) {
  assertConfigured(e);
  for (const pay of await db.stalePayments()) {
    // Se marca antes, para que un fallo o dos llamadas seguidas no la repitan.
    await db.setPayment(pay.reference, { updated_at: new Date().toISOString() });
    try {
      const tx: Tx = await wompi(e, f, `/transactions/${encodeURIComponent(pay.wompi_id!)}`, e.privateKey);
      if (tx.reference === pay.reference) await db.apply(tx);
    } catch (err) {
      console.error('sync', pay.reference, err instanceof Error ? err.message : err);
    }
  }
  return { ok: true };
}

/** Aviso de Wompi. Devuelve el código HTTP de respuesta. */
export async function webhook(e: Env, db: Db, body: Body): Promise<number> {
  if (!e.events) return 503; // sin secreto no se puede verificar nada
  const props: string[] = body?.signature?.properties ?? [];
  const value = (path: string) =>
    path.split('.').reduce((o: Body, k) => (o == null ? o : o[k]), body?.data);
  const sum = await sha256hex(props.map((p) => String(value(p) ?? '')).join('') + body?.timestamp + e.events);
  if (sum !== String(body?.signature?.checksum ?? '').toLowerCase()) return 401;
  // Los datos que activan el plan deben venir firmados.
  const need = ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'];
  if (!need.every((n) => props.includes(n))) return 401;
  if (body.event === 'transaction.updated') await db.apply(body.data.transaction);
  return 200;
}
