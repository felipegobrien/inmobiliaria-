import { createClient } from 'npm:@supabase/supabase-js@2';
import type { Db, Env } from './pagos.ts';

const get = (k: string) => (Deno.env.get(k) ?? '').trim();

export const env: Env = {
  env: get('WOMPI_ENV') === 'prod' ? 'prod' : 'sandbox',
  publicKey: get('WOMPI_PUBLIC_KEY'),
  privateKey: get('WOMPI_PRIVATE_KEY'),
  integrity: get('WOMPI_INTEGRITY_SECRET'),
  events: get('WOMPI_EVENTS_SECRET'),
  siteUrl: get('SITE_URL') || 'https://ercada.com',
};

export const sb = createClient(get('SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

// deno-lint-ignore no-explicit-any
function ok<T>(r: { data: T; error: any }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

const UUID = /^[0-9a-f-]{36}$/i;

export const db: Db = {
  property: async (id) =>
    UUID.test(id)
      ? ok(await sb.from('properties').select('id, owner_id').eq('id', id).maybeSingle())
      : null,
  plan: async (id) => ok(await sb.from('plans').select('id, price').eq('id', id).maybeSingle()),
  profile: async (id) =>
    ok(await sb.from('profiles').select('full_name, phone').eq('id', id).maybeSingle()),
  recentPayments: async (userId) => {
    const r = await sb.from('payments').select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', new Date(Date.now() - 3600_000).toISOString());
    if (r.error) throw new Error(r.error.message);
    return r.count ?? 0;
  },
  createPayment: async (p) => { ok(await sb.from('payments').insert(p)); },
  setPayment: async (reference, fields) => {
    ok(await sb.from('payments').update(fields).eq('reference', reference));
  },
  payment: async (reference) =>
    ok(await sb.from('payments').select('reference, user_id, wompi_id, status')
      .eq('reference', reference).maybeSingle()),
  stalePayments: async () =>
    ok(await sb.from('payments').select('reference, user_id, wompi_id, status')
      .eq('status', 'PENDING').not('wompi_id', 'is', null)
      .gte('created_at', new Date(Date.now() - 3 * 86400_000).toISOString())
      .lt('updated_at', new Date(Date.now() - 4 * 60_000).toISOString())
      .order('updated_at').limit(20)) ?? [],
  apply: async (tx) =>
    ok(await sb.rpc('apply_payment', {
      p_reference: tx.reference, p_wompi_id: tx.id, p_status: tx.status,
      p_amount_in_cents: tx.amount_in_cents, p_currency: tx.currency,
    })),
};
