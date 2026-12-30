// Dominio propio de la inmobiliaria. Todo exige sesión iniciada, menos "sync",
// que solo revisa los dominios pendientes y no devuelve datos.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  type DomainDb, type DomainEnv, DomainError, remove, save, status, sync,
} from '../_shared/dominios.ts';

const get = (k: string) => (Deno.env.get(k) ?? '').trim();

const env: DomainEnv = {
  token: get('VERCEL_TOKEN'),
  project: get('VERCEL_PROJECT') || 'inmobiliaria-web',
  team: get('VERCEL_TEAM') || 'felipegobrien-7821s-projects',
};

const sb = createClient(get('SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

function ok(r: { data: any; error: any }): any {
  if (r.error?.code === '23505') {
    throw new DomainError('Ese dominio ya lo está usando otra inmobiliaria.');
  }
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const DAY = 86400_000;

const db: DomainDb = {
  isAgency: async (id) =>
    ok(await sb.from('profiles').select('role').eq('id', id).maybeSingle())?.role === 'inmobiliaria',
  mine: async (id) =>
    ok(await sb.from('agency_domains').select('*').eq('owner_id', id).maybeSingle()),
  taken: async (domain, id) => {
    const [a, b] = await Promise.all([
      sb.from('agency_domains').select('owner_id').eq('domain', domain).neq('owner_id', id),
      sb.from('profiles').select('id').ilike('agency_domain', domain).neq('id', id),
    ]);
    return ok(a).length + ok(b).length > 0;
  },
  count: async () => {
    const r = await sb.from('agency_domains').select('owner_id', { count: 'exact', head: true });
    if (r.error) throw new Error(r.error.message);
    return r.count ?? 0;
  },
  claim: async (id, domain, records) => {
    const now = new Date().toISOString();
    ok(await sb.from('agency_domains').upsert({
      owner_id: id, domain, records, status: 'pendiente', changed_at: now, checked_at: now,
    }));
  },
  checked: async (row, active, records) => {
    const changed = active !== (row.status === 'activo');
    const now = new Date().toISOString();
    ok(await sb.from('agency_domains').update({
      records, checked_at: now, status: active ? 'activo' : 'pendiente',
      ...(changed ? { changed_at: now } : {}),
    }).eq('owner_id', row.owner_id).eq('domain', row.domain));
  },
  remove: async (id) => {
    ok(await sb.from('agency_domains').delete().eq('owner_id', id));
  },
  // Pendientes siempre; los activos, una vez al día.
  due: async () =>
    ok(await sb.from('agency_domains').select('*')
      .or(`status.eq.pendiente,checked_at.lt.${ago(DAY)}`)
      .order('checked_at', { nullsFirst: true }).limit(15)) ?? [],
  expired: async () =>
    ok(await sb.from('agency_domains').select('*')
      .eq('status', 'pendiente').lt('changed_at', ago(14 * DAY)).limit(5)) ?? [],
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (code: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status: code,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const body = await req.json();
    if (body.action === 'sync') return json(200, await sync(env, fetch, db));
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data } = await sb.auth.getUser(token);
    const id = data.user?.id;
    if (!id) return json(401, { error: 'Inicia sesión para conectar tu dominio.' });
    if (body.action === 'status') return json(200, await status(env, fetch, db, id));
    if (body.action === 'save') return json(200, await save(env, fetch, db, id, body.domain));
    if (body.action === 'remove') return json(200, await remove(env, fetch, db, id));
    return json(400, { error: 'Acción no válida.' });
  } catch (e) {
    if (e instanceof DomainError) return json(400, { error: e.message });
    console.error(e);
    return json(500, { error: 'No pudimos conectar el dominio. Inténtalo de nuevo en unos minutos.' });
  }
});
