// Avisos por correo: textos y envío de la cola. Sin dependencias, para probarlo.
export type Kind =
  // Para Ercada
  | 'solicitud' | 'registro' | 'contacto' | 'publicacion' | 'pago' | 'denuncia'
  // Para la persona
  | 'recibida' | 'aprobada' | 'rechazada' | 'interesado';

const TO_USER: Kind[] = ['recibida', 'aprobada', 'rechazada', 'interesado'];

export interface Pending {
  id: string;
  kind: Kind;
  attempts: number;
  data: Record<string, string | number | null>;
  /** Cuenta relacionada: quien se registró, publicó, pagó o recibe el aviso. */
  email: string | null;
  phone: string | null;
}

export interface MailEnv {
  apiKey: string;
  from: string;
  /** Buzón de Ercada: recibe las solicitudes y las respuestas. */
  inbox: string;
  siteUrl: string;
}

export interface MailDb {
  pending(): Promise<Pending[]>;
  promoDays(): Promise<number>;
  sent(id: string): Promise<void>;
  failed(id: string, attempts: number, error: string): Promise<void>;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const oneLine = (s: unknown, max = 80) =>
  String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
// Lo que escribe un visitante no debe llevar enlaces a la bandeja de otro.
const noLinks = (s: string) =>
  s.replace(/(https?:\/\/|www\.)\S+/gi, '[enlace]');
const isEmail = (s: unknown): s is string =>
  typeof s === 'string' && /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[a-z]{2,}$/i.test(s);
const pesos = (n: unknown) => '$' + Number(n).toLocaleString('es-CO');
const waLink = (phone: string) => {
  const d = phone.replace(/\D/g, '');
  const full = d.length === 10 ? '57' + d : d;
  return full.length >= 11 && full.length <= 15 ? `https://wa.me/${full}` : null;
};

export function buildMail(p: Pending, env: MailEnv, promoDays: number) {
  const d = p.data;
  const company = oneLine(d.company);
  const home = noLinks(oneLine(d.title)) || 'Inmueble';
  const place = [home, oneLine(d.city)].filter(Boolean).join(', ');
  const page = `${env.siteUrl}/inmobiliarias`;
  const listing = d.property_id ? `${env.siteUrl}/inmueble/${d.property_id}` : null;
  let subject: string, title: string, lines: string[] = [];
  let action: [string, string] | null = listing ? ['Ver el inmueble', listing] : null;
  let facts: [string, unknown][] = [];

  switch (p.kind) {
    case 'solicitud':
      subject = `Nueva inmobiliaria: ${company}`;
      title = 'Una inmobiliaria quiere entrar a Ercada';
      facts = [
        ['Inmobiliaria', company], ['WhatsApp', d.phone], ['Ciudad', d.city],
        ['NIT', d.nit], ['Página web', d.website], ['Correo', p.email],
      ];
      lines = [
        'Revisa que la empresa exista. Luego apruébala o recházala en la app: Mi cuenta, Panel de administración.',
      ];
      break;
    case 'registro':
      subject = 'Nueva cuenta en Ercada';
      title = 'Alguien creó una cuenta';
      facts = [['Nombre', d.name], ['Correo', p.email], ['Teléfono', p.phone]];
      break;
    case 'contacto':
      subject = `Nuevo contacto: ${place}`;
      title = 'Alguien pidió el contacto de un inmueble';
      facts = [['Inmueble', place], ['Código', d.code], ['Interesado', d.name]];
      lines = ['Quien publicó ya recibió los datos para responderle.'];
      break;
    case 'publicacion':
      subject = `Nuevo inmueble: ${place}`;
      title = 'Hay un inmueble nuevo publicado';
      facts = [
        ['Inmueble', place], ['Código', d.code],
        ['Precio', d.price ? pesos(d.price) : null], ['Publicado por', p.email],
      ];
      break;
    case 'pago':
      subject = `Pago recibido: ${pesos(d.price)}`;
      title = 'Recibiste un pago';
      facts = [
        ['Valor', pesos(d.price)], ['Inmueble', home], ['Código', d.code],
        ['Pagado por', p.email], ['Referencia', d.reference],
      ];
      lines = ['El inmueble ya quedó destacado.'];
      break;
    case 'denuncia':
      subject = `Reportaron un inmueble: ${home}`;
      title = 'Reportaron un inmueble';
      facts = [
        ['Inmueble', home], ['Código', d.code], ['Motivo', d.reason],
        ['Detalle', noLinks(oneLine(d.message, 500))],
      ];
      lines = ['Revísalo en la app: Mi cuenta, Panel de administración.'];
      break;
    case 'interesado': {
      subject = `Alguien está interesado en ${home}`;
      title = 'Tienes un interesado';
      facts = [
        ['Inmueble', place], ['Nombre', noLinks(oneLine(d.name))], ['Teléfono', d.phone],
        ['Correo', isEmail(d.email) ? d.email : null],
        ['Mensaje', noLinks(oneLine(d.message, 500))],
      ];
      lines = ['Respóndele pronto: suele escribir a varios a la vez.'];
      const wa = waLink(oneLine(d.phone));
      action = wa ? ['Escribirle por WhatsApp', wa] : ['Ver mis inmuebles', `${env.siteUrl}/mis-inmuebles`];
      break;
    }
    case 'recibida':
      subject = 'Recibimos la solicitud de tu inmobiliaria';
      title = 'Recibimos tu solicitud';
      lines = [
        `Vamos a revisar los datos de ${company}. Te escribiremos cuando la cuenta esté activa.`,
        'Mientras tanto ya puedes subir tus inmuebles gratis.' +
        (promoDays > 0 ? ' Al activar la cuenta quedarán destacados.' : ''),
      ];
      action = ['Subir un inmueble', `${env.siteUrl}/publicar`];
      break;
    case 'aprobada':
      subject = 'Tu inmobiliaria ya está activa en Ercada';
      title = 'Tu inmobiliaria ya está activa';
      lines = [
        `${company} ya tiene su página en Ercada. Publica tus inmuebles y compártela con tus clientes.`,
        ...(promoDays > 0
          ? [`Durante ${promoDays} días tus inmuebles salen destacados sin costo. Después no hay cobro automático.`]
          : []),
      ];
      action = ['Ver mi cuenta', page];
      break;
    case 'rechazada':
      subject = 'No pudimos aprobar tu solicitud';
      title = 'No pudimos aprobar tu solicitud';
      lines = [
        `No logramos confirmar los datos de ${company}. Revísalos y envía la solicitud de nuevo.`,
        'Si crees que es un error, responde a este correo y lo miramos.',
      ];
      action = ['Corregir y enviar de nuevo', page];
      break;
  }
  const shown = facts
    .map(([k, v]) => [k, oneLine(v, 500)] as const)
    .filter(([, v]) => v);
  const toUser = TO_USER.includes(p.kind);
  const why = p.kind === 'interesado'
    ? 'Recibes este correo porque publicaste un inmueble en Ercada.'
    : toUser ? 'Recibes este correo porque registraste una inmobiliaria en Ercada.' : '';

  const text = [
    title, '',
    ...shown.map(([k, v]) => `${k}: ${v}`), ...(shown.length ? [''] : []),
    ...lines.flatMap((l) => [l, '']),
    ...(action ? [`${action[0]}: ${action[1]}`, ''] : []),
    'Equipo Ercada', env.siteUrl,
  ].join('\n');

  const p16 = 'margin:0 0 16px;font-size:16px;line-height:1.5;color:#3f4a44';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#f4f8f5;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f8f5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#047857;padding:18px 28px"><img src="${esc(env.siteUrl)}/correo-logo.png" width="150" height="42" alt="ercada" style="display:block;border:0;color:#ffffff;font-size:24px;font-weight:bold"></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#14201a">${esc(title)}</h1>
${shown.length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;font-size:15px;line-height:1.5">${shown.map(([k, v]) => `<tr><td style="padding:3px 16px 3px 0;white-space:nowrap;color:#5f6b65;vertical-align:top">${esc(k)}</td><td style="padding:3px 0;word-break:break-word;overflow-wrap:anywhere;color:#14201a"><b>${esc(v)}</b></td></tr>`).join('')}</table>` : ''}
${lines.map((l) => `<p style="${p16}">${esc(l)}</p>`).join('\n')}
${action ? `<p style="margin:24px 0 0"><a href="${esc(action[1])}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:14px 24px;border-radius:10px">${esc(action[0])}</a></p>` : ''}
</td></tr>
<tr><td style="padding:0 28px 28px;font-size:13px;line-height:1.5;color:#5f6b65">Equipo Ercada · <a href="${esc(env.siteUrl)}" style="color:#047857">ercada.com</a>${why ? `<br>${why}` : ''}</td></tr>
</table></td></tr></table></body></html>`;

  return {
    from: env.from,
    to: [toUser ? p.email ?? '' : env.inbox],
    // Al responder, el correo le llega a la otra persona.
    reply_to: p.kind === 'interesado'
      ? (isEmail(d.email) ? d.email : env.inbox)
      : (p.kind === 'solicitud' || p.kind === 'registro') && isEmail(p.email)
      ? p.email
      : env.inbox,
    subject, html, text,
  };
}

/** Envía lo pendiente. Se puede llamar varias veces: cada aviso sale una vez. */
export async function sendPending(env: MailEnv, f: typeof fetch, db: MailDb) {
  if (!env.apiKey) return { ok: false, reason: 'sin configurar' };
  const pending = await db.pending();
  if (!pending.length) return { ok: true };
  const days = await db.promoDays();
  for (const p of pending) {
    const mail = buildMail(p, env, days);
    if (!mail.to[0]) {
      await db.failed(p.id, 5, 'La cuenta no tiene correo');
      continue;
    }
    try {
      const r = await f('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.apiKey}`,
          'Content-Type': 'application/json',
          'User-Agent': 'ercada-avisos/1.0',
          // Si dos envíos coinciden, Resend entrega uno solo.
          'Idempotency-Key': p.id,
        },
        body: JSON.stringify(mail),
        signal: AbortSignal.timeout(10_000),
      });
      if (r.ok) await db.sent(p.id);
      else {
        const error = `${r.status} ${(await r.text()).slice(0, 200)}`;
        // Cupo o ritmo agotado: se deja en cola sin gastar el intento.
        if (r.status === 429) {
          await db.failed(p.id, p.attempts, error);
          break;
        }
        await db.failed(p.id, p.attempts + 1, error);
      }
    } catch (e) {
      await db.failed(p.id, p.attempts + 1, String(e).slice(0, 200));
    }
  }
  return { ok: true };
}
