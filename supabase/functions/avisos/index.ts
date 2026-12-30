// Envía los avisos en cola. La llaman la base de datos y la tarea de cada 5
// minutos; no recibe ni devuelve datos, así que no exige sesión.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'npm:@supabase/supabase-js@2';
import { type Home, type MailDb, type MailEnv, sendPending } from '../_shared/avisos.ts';

const get = (k: string) => (Deno.env.get(k) ?? '').trim();

const env: MailEnv = {
  apiKey: get('RESEND_API_KEY'),
  from: get('EMAIL_FROM') || 'Ercada <avisos@correo.ercada.com>',
  inbox: get('EMAIL_INBOX') || 'hola@ercada.com',
  siteUrl: get('SITE_URL') || 'https://ercada.com',
};

const sb = createClient(get('SUPABASE_URL'), get('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false },
});

function ok(r: { data: any; error: any }): any {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/** Datos para la ficha del inmueble. Si fallan, el correo sale sin ellos. */
async function getHome(id: unknown): Promise<Home | null> {
  if (!id) return null;
  const { data, error } = await sb.from('properties')
    .select('price, city, neighborhood, expires_at, property_images(url, is_cover, position)')
    .eq('id', id).maybeSingle();
  if (error) console.error('ficha', error.message);
  if (!data) return null;
  const { property_images: images, ...home } = data;
  const [cover] = [...(images ?? [])].sort((a, b) =>
    Number(b.is_cover) - Number(a.is_cover) || a.position - b.position
  );
  return { ...home, photo: cover?.url ?? null };
}

const db: MailDb = {
  pending: async () => {
    const rows = ok(
      await sb.from('email_outbox').select('id, kind, attempts, data, user_id')
        .is('sent_at', null).lt('attempts', 5)
        .gte('created_at', new Date(Date.now() - 86400_000).toISOString())
        .order('created_at').limit(10),
    ) ?? [];
    return await Promise.all(rows.map(async ({ user_id, ...row }: any) => {
      const home = await getHome(row.data?.property_id);
      if (!user_id) return { ...row, home, email: null, phone: null };
      const { data, error } = await sb.auth.admin.getUserById(user_id);
      if (error) throw new Error(error.message);
      const profile = ok(
        await sb.from('profiles').select('phone').eq('id', user_id).maybeSingle(),
      );
      return { ...row, home, email: data.user?.email ?? null, phone: profile?.phone ?? null };
    }));
  },
  promoDays: async () => {
    const rows = ok(
      await sb.from('app_settings').select('key, value')
        .in('key', ['agency_promo_enabled', 'agency_promo_days']),
    ) ?? [];
    const s = Object.fromEntries(rows.map((r: any) => [r.key, r.value]));
    return s.agency_promo_enabled === 'true' ? Number(s.agency_promo_days) || 0 : 0;
  },
  sent: async (id) => {
    ok(await sb.from('email_outbox')
      .update({ sent_at: new Date().toISOString(), last_error: null, data: {} }).eq('id', id));
  },
  failed: async (id, attempts, error) => {
    console.error('aviso', id, error);
    ok(await sb.from('email_outbox').update({ attempts, last_error: error }).eq('id', id));
  },
};

Deno.serve(async () => {
  try {
    const r = await sendPending(env, fetch, db);
    return Response.json({ ok: r.ok });
  } catch (e) {
    console.error(e);
    return Response.json({ ok: false }, { status: 500 });
  }
});
