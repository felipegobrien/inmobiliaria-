// Avisos de Wompi (Eventos). Se publica con --no-verify-jwt: la firma es la seguridad.
import { webhook } from '../_shared/pagos.ts';
import { db, env } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  let body;
  try {
    body = await req.json();
  } catch {
    return new Response('bad request', { status: 400 });
  }
  try {
    return new Response(null, { status: await webhook(env, db, body) });
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500 }); // Wompi reintenta
  }
});
