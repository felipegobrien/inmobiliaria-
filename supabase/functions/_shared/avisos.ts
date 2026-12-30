// Avisos por correo: textos y envío de la cola. Sin dependencias, para probarlo.
export type Kind =
  // Para Ercada
  | 'solicitud' | 'registro' | 'contacto' | 'publicacion' | 'pago' | 'denuncia'
  // Para la persona
  | 'recibida' | 'aprobada' | 'rechazada' | 'interesado'
  | 'bienvenida' | 'publicado' | 'porvencer' | 'recibo' | 'dominio';

// Avisos para la persona, con el motivo que va al pie.
const AGENCY = 'registraste una inmobiliaria en Ercada';
const LISTING = 'publicaste un inmueble en Ercada';
const TO_USER: Partial<Record<Kind, string>> = {
  recibida: AGENCY, aprobada: AGENCY, rechazada: AGENCY, dominio: AGENCY,
  interesado: LISTING, publicado: LISTING, porvencer: LISTING,
  bienvenida: 'creaste una cuenta en Ercada',
  recibo: 'hiciste un pago en Ercada',
};

export interface Home {
  price: number | null;
  city: string | null;
  neighborhood: string | null;
  photo: string | null;
  expires_at?: string | null;
}

export interface Pending {
  id: string;
  kind: Kind;
  attempts: number;
  data: Record<string, string | number | boolean | string[] | null>;
  /** Cuenta relacionada: quien se registró, publicó, pagó o recibe el aviso. */
  email: string | null;
  phone: string | null;
  /** Inmueble del aviso, si todavía existe. */
  home?: Home | null;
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
const fecha = (s: unknown) => {
  const d = new Date(/^\d{4}-\d\d-\d\d$/.test(String(s)) ? `${s}T12:00:00-05:00` : String(s ?? ''));
  return isNaN(+d) ? '' : d.toLocaleDateString('es-CO', {
    timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric',
  });
};
const waLink = (phone: string) => {
  const d = phone.replace(/\D/g, '');
  const full = d.length === 10 ? '57' + d : d;
  return full.length >= 11 && full.length <= 15 ? `https://wa.me/${full}` : null;
};

export function buildMail(pending: Pending, env: MailEnv, promoDays: number) {
  const d = pending.data;
  // De prueba: todos llegan al buzón de Ercada, con una cuenta inventada.
  const test = d.prueba === true;
  const p = test ? { ...pending, email: 'cuenta@ejemplo.com', phone: '300 555 0100' } : pending;
  const company = oneLine(d.company);
  const home = noLinks(oneLine(d.title)) || 'Inmueble';
  const place = [home, oneLine(d.city)].filter(Boolean).join(', ');
  const page = `${env.siteUrl}/inmobiliarias`;
  const listing = d.property_id ? `${env.siteUrl}/inmueble/${d.property_id}` : null;
  // sub va bajo el título; lines, después de los datos.
  let subject: string, title: string, sub: string, lines: string[] = [];
  let actions: [string, string][] = listing ? [['Ver el inmueble', listing]] : [];
  let facts: [string, unknown][] = [];
  let message = '';
  let price: unknown = p.home?.price;

  switch (p.kind) {
    case 'solicitud':
      subject = `Nueva inmobiliaria: ${company}`;
      title = 'Una inmobiliaria quiere entrar a Ercada';
      sub = 'Revisa que la empresa exista antes de aprobarla.';
      facts = [
        ['Inmobiliaria', company], ['WhatsApp', d.phone], ['Ciudad', d.city],
        ['NIT', d.nit], ['Página web', d.website], ['Correo', p.email],
      ];
      lines = ['Apruébala o recházala en la app: Mi cuenta, Panel de administración.'];
      break;
    case 'registro':
      subject = 'Nueva cuenta en Ercada';
      title = 'Alguien creó una cuenta';
      sub = 'Estos son los datos que dejó.';
      facts = [['Nombre', d.name], ['Correo', p.email], ['Teléfono', p.phone]];
      break;
    case 'contacto':
      subject = `Nuevo contacto: ${place}`;
      title = 'Alguien pidió el contacto de un inmueble';
      sub = 'Quien publicó ya recibió los datos para responderle.';
      facts = [['Interesado', d.name]];
      break;
    case 'publicacion':
      subject = `Nuevo inmueble: ${place}`;
      title = 'Hay un inmueble nuevo';
      sub = 'Ya está publicado en Ercada.';
      price ??= d.price;
      facts = [['Publicado por', p.email]];
      break;
    case 'pago':
      subject = `Pago recibido: ${pesos(d.price)}`;
      title = `Recibiste un pago de ${pesos(d.price)}`;
      sub = 'El inmueble ya quedó destacado.';
      facts = [
        ['Valor', pesos(d.price)], ['Pagado por', p.email], ['Referencia', d.reference],
      ];
      break;
    case 'denuncia':
      subject = `Reportaron un inmueble: ${home}`;
      title = 'Reportaron un inmueble';
      sub = 'Revísalo en la app: Mi cuenta, Panel de administración.';
      facts = [['Motivo', d.reason]];
      message = noLinks(oneLine(d.message, 500));
      break;
    case 'interesado': {
      subject = `Alguien está interesado en ${home}`;
      title = 'Tienes un interesado';
      sub = 'Respóndele pronto: suele escribir a varios a la vez.';
      const mail = isEmail(d.email) ? d.email : null;
      facts = [['Nombre', noLinks(oneLine(d.name))], ['Teléfono', d.phone], ['Correo', mail]];
      message = noLinks(oneLine(d.message, 500));
      const wa = waLink(oneLine(d.phone));
      actions = [];
      if (wa) actions.push(['WhatsApp', wa]);
      if (mail) actions.push(['Responder correo', `mailto:${mail}`]);
      if (!actions.length) actions = [['Ver mis inmuebles', `${env.siteUrl}/mis-inmuebles`]];
      break;
    }
    case 'bienvenida':
      subject = 'Tu cuenta en Ercada ya está lista';
      title = 'Te damos la bienvenida a Ercada';
      sub = 'Tu cuenta ya está lista.';
      lines = [
        'Publicar un inmueble es gratis, y los interesados te contactan directamente.',
        '¿Tienes una inmobiliaria? Regístrala y tendrás tu propia página con todos tus inmuebles.',
      ];
      actions = [
        ['Publicar un inmueble', `${env.siteUrl}/publicar`],
        ['Registrar inmobiliaria', page],
      ];
      break;
    case 'publicado': {
      const until = fecha(p.home?.expires_at);
      subject = `Tu inmueble ya está publicado: ${home}`;
      title = 'Tu inmueble ya está publicado';
      sub = until ? `Estará visible hasta el ${until}.` : 'Ya lo pueden ver en Ercada.';
      price ??= d.price;
      lines = ['Compártelo por WhatsApp y en tus redes para que lo vean más personas. Te escribiremos cuando alguien pida el contacto.'];
      actions.push(['Mis inmuebles', `${env.siteUrl}/mis-inmuebles`]);
      break;
    }
    case 'porvencer': {
      const n = Number(d.count) || 1;
      const titles = Array.isArray(d.titles) ? d.titles : [];
      subject = n > 1 ? `${n} inmuebles tuyos están por vencer` : `Tu inmueble está por vencer: ${home}`;
      title = n > 1 ? `${n} inmuebles tuyos están por vencer` : 'Tu inmueble está por vencer';
      sub = `El ${fecha(d.due)} ${n > 1 ? 'dejan' : 'deja'} de salir en Ercada.`;
      facts = titles.map((t, i) => [`${i + 1}`, noLinks(oneLine(t))]);
      if (n > titles.length && titles.length) facts.push(['Y', `${n - titles.length} más`]);
      lines = [
        'Renovarlo es gratis: entra a Mis inmuebles y toca Republicar.',
        'Si ya lo vendiste o lo arrendaste, márcalo ahí mismo.',
      ];
      actions = [['Renovar en Mis inmuebles', `${env.siteUrl}/mis-inmuebles`]];
      break;
    }
    case 'recibo':
      subject = `Recibimos tu pago de ${pesos(d.price)}`;
      title = 'Recibimos tu pago';
      sub = 'Tu inmueble ya está destacado.';
      facts = [
        ['Valor', pesos(d.price)], ['Fecha', fecha(d.date)],
        ['Destacado hasta', fecha(p.home?.expires_at)], ['Referencia', d.reference],
      ];
      lines = ['Guarda este correo como comprobante. Si tienes alguna duda, respóndelo.'];
      break;
    case 'dominio': {
      const domain = oneLine(d.domain, 100);
      subject = `Tu página ya funciona en ${domain}`;
      title = 'Tu dominio ya funciona';
      sub = `Tu página ya sale en ${domain}.`;
      lines = ['Compártelo con tus clientes. El enlace anterior de Ercada también sigue funcionando.'];
      actions = [['Ver mi página', `https://${domain}`]];
      break;
    }
    case 'recibida':
      subject = 'Recibimos la solicitud de tu inmobiliaria';
      title = 'Recibimos tu solicitud';
      sub = `Vamos a revisar los datos de ${company}.`;
      lines = [
        'Te escribiremos cuando la cuenta esté activa.',
        'Mientras tanto ya puedes subir tus inmuebles gratis.' +
        (promoDays > 0 ? ' Al activar la cuenta quedarán destacados.' : ''),
      ];
      actions = [['Subir un inmueble', `${env.siteUrl}/publicar`]];
      break;
    case 'aprobada':
      subject = 'Tu inmobiliaria ya está activa en Ercada';
      title = 'Tu inmobiliaria ya está activa';
      sub = `${company} ya tiene su propia página.`;
      lines = [
        'Publica tus inmuebles y comparte la página con tus clientes. El enlace está en tu cuenta.',
        ...(promoDays > 0
          ? [`Durante ${promoDays} días tus inmuebles salen destacados sin costo. Después no hay cobro automático.`]
          : []),
      ];
      actions = [['Ver mi cuenta', page]];
      break;
    case 'rechazada':
      subject = 'No pudimos aprobar tu solicitud';
      title = 'No pudimos aprobar tu solicitud';
      sub = `No logramos confirmar los datos de ${company}.`;
      lines = [
        'Revísalos y envía la solicitud de nuevo.',
        'Si crees que es un error, responde a este correo y lo miramos.',
      ];
      actions = [['Corregir y enviar de nuevo', page]];
      break;
  }
  const shown = facts
    .map(([k, v]) => [k, oneLine(v, 500)] as const)
    .filter(([, v]) => v);
  // Ficha del inmueble: sale en todos los avisos que hablan de uno.
  const card = listing && {
    title: home,
    place: noLinks([p.home?.neighborhood, p.home?.city ?? d.city].map((x) => oneLine(x)).filter(Boolean).join(', ')),
    price: Number(price) > 0 ? pesos(price) : '',
    code: d.code ? `Código ${oneLine(d.code)}` : '',
    photo: /^https:\/\//.test(p.home?.photo ?? '') ? p.home!.photo! : null,
  };
  const reason = TO_USER[p.kind];
  const toUser = !!reason;
  const why = reason ? `Recibes este correo porque ${reason}.` : '';

  const text = [
    title, sub, '',
    ...(card ? [[card.title, card.place, card.price, card.code].filter(Boolean).join(' · '), ''] : []),
    ...shown.map(([k, v]) => `${k}: ${v}`), ...(shown.length ? [''] : []),
    ...(message ? [message, ''] : []),
    ...lines.flatMap((l) => [l, '']),
    ...actions.map(([k, url]) => `${k}: ${url}`), ...(actions.length ? [''] : []),
    'Equipo Ercada', env.siteUrl,
  ].join('\n');

  const table = 'role="presentation" width="100%" cellpadding="0" cellspacing="0"';
  const site = esc(env.siteUrl);
  const cardHtml = card
    ? `<table ${table} style="margin-top:24px;background:#ffffff;border-radius:12px"><tr>
${card.photo ? `<td width="112" style="padding:14px 0 14px 14px"><img src="${esc(card.photo)}" width="112" height="88" alt="" style="display:block;width:112px;height:88px;object-fit:cover;border:0;border-radius:8px"></td>` : ''}
<td style="padding:14px;font-size:14px;line-height:1.6;color:#5f6b65"><b style="font-size:17px;line-height:1.3;color:#14201a">${esc(card.title)}</b>${[
      card.place && esc(card.place),
      card.price && `<b style="font-size:16px;color:#047857">${esc(card.price)}</b>`,
      card.code && esc(card.code),
    ].filter(Boolean).map((x) => `<br>${x}`).join('')}</td></tr></table>`
    : '';
  const line = 'padding:12px 0;border-bottom:1px solid #d9e5de;font-size:15px;line-height:1.4;vertical-align:top';
  const factsHtml = shown.length
    ? `<table ${table} style="margin-bottom:20px">${shown.map(([k, v]) =>
      `<tr><td style="${line};padding-right:16px;white-space:nowrap;color:#5f6b65">${esc(k)}</td><td align="right" style="${line};word-break:break-word;overflow-wrap:anywhere;color:#14201a"><b>${esc(v)}</b></td></tr>`
    ).join('')}</table>`
    : '';
  const messageHtml = message
    ? `<table ${table} style="margin-bottom:20px"><tr><td style="background:#e5f3ec;border-radius:10px;padding:16px;font-size:16px;line-height:1.55;overflow-wrap:anywhere;color:#14201a">${esc(message)}</td></tr></table>`
    : '';
  const linesHtml = lines
    .map((l) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:#3f4a44">${esc(l)}</p>`).join('');
  const actionsHtml = actions.length
    ? `<table ${table} style="table-layout:fixed"><tr>${actions.map(([k, url], i) =>
      `<td width="${100 / actions.length}%" style="padding-left:${i ? 12 : 0}px"><a href="${esc(url)}" style="display:block;border:2px solid #047857;border-radius:10px;padding:13px 4px;text-align:center;text-decoration:none;font-size:15px;font-weight:bold;${i ? 'background:#ffffff;color:#047857' : 'background:#047857;color:#ffffff'}">${esc(k)}</a></td>`
    ).join('')}</tr></table>`
    : '';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#eef4f0;font-family:Arial,Helvetica,sans-serif">
<table ${table} style="background:#eef4f0"><tr><td align="center" style="padding:24px 12px">
<table ${table} style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#047857;padding:28px 24px"><img src="${site}/correo-logo.png" width="150" height="42" alt="ercada" style="display:block;border:0;color:#ffffff;font-size:24px;font-weight:bold">
<h1 style="margin:28px 0 0;font-size:28px;line-height:1.2;color:#ffffff">${esc(title)}</h1>
<p style="margin:8px 0 0;font-size:16px;line-height:1.5;color:#d5efe3">${esc(sub)}</p>
${cardHtml}</td></tr>
<tr><td style="padding:24px">${factsHtml}${messageHtml}${linesHtml}${actionsHtml}</td></tr>
</table>
<table ${table} style="max-width:560px"><tr><td style="padding:20px 24px 0;font-size:13px;line-height:1.6;color:#5f6b65">Ercada · <a href="${site}" style="color:#047857">ercada.com</a> · <a href="mailto:${esc(env.inbox)}" style="color:#047857">${esc(env.inbox)}</a>${why ? `<br>${why}` : ''}</td></tr></table>
</td></tr></table></body></html>`;

  return {
    from: env.from,
    to: [toUser && !test ? p.email ?? '' : env.inbox],
    // Al responder, el correo le llega a la otra persona.
    reply_to: p.kind === 'interesado'
      ? (isEmail(d.email) ? d.email : env.inbox)
      : (p.kind === 'solicitud' || p.kind === 'registro') && isEmail(p.email)
      ? p.email
      : env.inbox,
    subject: test ? `[Prueba] ${subject}` : subject, html, text,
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
