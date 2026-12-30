// Pagos de Ercada: configuración, creación y estado. Todo exige sesión iniciada,
// menos "sync", que solo revisa pagos pendientes y no devuelve datos.
import { config, create, PayError, status, sync } from '../_shared/pagos.ts';
import { db, env, sb } from '../_shared/supabase.ts';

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
    const user = data.user;
    if (!user?.email) return json(401, { error: 'Inicia sesión para pagar.' });
    const me = { id: user.id, email: user.email };
    if (body.action === 'config') return json(200, await config(env, fetch, db));
    if (body.action === 'create') return json(200, await create(env, fetch, db, me, body));
    if (body.action === 'status') return json(200, await status(env, fetch, db, me, body));
    return json(400, { error: 'Acción no válida.' });
  } catch (e) {
    if (e instanceof PayError) return json(400, { error: e.message });
    console.error(e);
    return json(500, { error: 'No se pudo procesar el pago. Intenta de nuevo.' });
  }
});
