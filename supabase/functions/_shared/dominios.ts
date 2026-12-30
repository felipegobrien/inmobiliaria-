// Dominio propio de cada inmobiliaria: lo agrega en Vercel, dice qué registros
// DNS faltan y lo activa cuando ya apunta bien. Sin dependencias, para probarlo.
// deno-lint-ignore-file no-explicit-any
export class DomainError extends Error {}

export interface DnsRecord {
  type: 'A' | 'CNAME' | 'TXT';
  name: string;
  value: string;
  ok: boolean;
}

export interface DomainRow {
  owner_id: string;
  domain: string;
  status: 'pendiente' | 'activo';
  records: DnsRecord[];
  changed_at: string;
  checked_at: string | null;
}

export interface DomainEnv {
  token: string;
  project: string;
  team: string;
}

export interface DomainDb {
  isAgency(userId: string): Promise<boolean>;
  mine(userId: string): Promise<DomainRow | null>;
  /** Otra cuenta ya tiene ese dominio, conectado o en proceso. */
  taken(domain: string, userId: string): Promise<boolean>;
  count(): Promise<number>;
  /** Guarda el dominio como pendiente. Falla si otra cuenta lo tomó antes. */
  claim(userId: string, domain: string, records: DnsRecord[]): Promise<void>;
  /** Resultado de una revisión; al activarse, el enlace de la página cambia. */
  checked(row: DomainRow, active: boolean, records: DnsRecord[]): Promise<void>;
  remove(userId: string): Promise<void>;
  due(): Promise<DomainRow[]>;
  expired(): Promise<DomainRow[]>;
}

// Vercel gratis admite 50 dominios por proyecto y cada inmobiliaria usa hasta 2.
const MAX_DOMAINS = 22;
const FORBIDDEN = ['ercada.com', 'vercel.app', 'vercel.com', 'supabase.co'];

/** "https://www.MiCasa.com/x" → "micasa.com". */
export function cleanDomain(input: unknown): string {
  let host = '';
  try {
    host = new URL(`https://${String(input ?? '').trim().replace(/^[a-z]+:\/\//i, '')}`).hostname;
  } catch { /* se rechaza abajo */ }
  host = host.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
  const valid = host.length <= 100 &&
    /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host);
  if (!valid) throw new DomainError('Escribe un dominio válido, como miinmobiliaria.com.');
  if (FORBIDDEN.some((d) => host === d || host.endsWith(`.${d}`))) {
    throw new DomainError('Ese dominio no se puede usar. Escribe el de tu inmobiliaria.');
  }
  return host;
}

async function vercel(env: DomainEnv, f: typeof fetch, method: string, path: string, body?: unknown) {
  const url = new URL(`https://api.vercel.com${path}`);
  if (env.team) url.searchParams.set(env.team.startsWith('team_') ? 'teamId' : 'slug', env.team);
  const r = await f(url.toString(), {
    method,
    headers: { Authorization: `Bearer ${env.token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  const data: any = await r.json().catch(() => ({}));
  return { status: r.status, ok: r.ok, data };
}

const api = (env: DomainEnv, f: typeof fetch) => {
  const base = `/projects/${encodeURIComponent(env.project)}/domains`;
  const fail = (what: string, r: { status: number; data: any }) =>
    new Error(`vercel ${what} ${r.status} ${r.data?.error?.code ?? ''}`);
  return {
    async get(domain: string) {
      const r = await vercel(env, f, 'GET', `/v9${base}/${domain}`);
      if (r.status === 404) return null;
      if (!r.ok) throw fail('get', r);
      return r.data;
    },
    async add(domain: string, redirect?: string) {
      const r = await vercel(env, f, 'POST', `/v10${base}`,
        redirect ? { name: domain, redirect, redirectStatusCode: 308 } : { name: domain });
      if (r.ok) return r.data;
      if (r.status === 409 || r.status === 403) {
        const mine = await this.get(domain); // ya estaba en este proyecto
        if (mine) return mine;
        throw new DomainError(
          'Ese dominio está conectado a otra página en Vercel. Quítalo de allá e inténtalo de nuevo.',
        );
      }
      if (r.status === 400) throw new DomainError('Ese dominio no existe o no se puede usar.');
      throw fail('add', r);
    },
    async verify(domain: string): Promise<boolean> {
      const r = await vercel(env, f, 'POST', `/v9${base}/${domain}/verify`);
      if (r.ok) return r.data.verified === true;
      if (r.status === 400) return false;
      throw fail('verify', r);
    },
    async config(domain: string) {
      const r = await vercel(env, f, 'GET',
        `/v6/domains/${domain}/config?projectIdOrName=${encodeURIComponent(env.project)}`);
      if (!r.ok) throw fail('config', r);
      return r.data;
    },
    async remove(domain: string) {
      for (const d of [`www.${domain}`, domain]) {
        const r = await vercel(env, f, 'DELETE', `/v9${base}/${d}`);
        if (!r.ok && r.status !== 404) throw fail('remove', r);
      }
    },
  };
};

const first = (list: any): string => {
  const [best] = [...(list ?? [])].sort((a: any, b: any) => a.rank - b.rank);
  return String([best?.value].flat()[0] ?? '').replace(/\.$/, '');
};

/** Qué registros necesita el dominio y cuáles ya están bien. */
async function inspect(env: DomainEnv, f: typeof fetch, domain: string) {
  const v = api(env, f);
  const [info, www] = await Promise.all([v.get(domain), v.get(`www.${domain}`)]);
  if (!info) return null;
  const verified = info.verified || await v.verify(domain);
  const [config, wwwConfig] = await Promise.all([
    v.config(domain), www ? v.config(`www.${domain}`) : null,
  ]);
  const apex: string = info.apexName;
  const label = domain === apex ? '@' : domain.slice(0, -apex.length - 1);
  const records: DnsRecord[] = [];
  for (const t of info.verification ?? []) {
    if (verified) break;
    records.push({
      type: 'TXT', name: String(t.domain).replace(`.${apex}`, ''), value: String(t.value), ok: false,
    });
  }
  const main = label === '@'
    ? { type: 'A' as const, value: first(config.recommendedIPv4) }
    : { type: 'CNAME' as const, value: first(config.recommendedCNAME) };
  records.push({ ...main, name: label, ok: !config.misconfigured });
  if (wwwConfig) {
    records.push({
      type: 'CNAME', name: label === '@' ? 'www' : `www.${label}`,
      value: first(wwwConfig.recommendedCNAME), ok: !wwwConfig.misconfigured,
    });
  }
  if (records.some((r) => !r.value)) throw new Error('vercel no devolvió los registros');
  return { active: verified && !config.misconfigured, records };
}

const view = (row: DomainRow | null) =>
  row ? { domain: row.domain, status: row.status, records: row.records } : { domain: null };

async function check(env: DomainEnv, f: typeof fetch, db: DomainDb, row: DomainRow) {
  let r = await inspect(env, f, row.domain);
  if (!r) { // alguien lo quitó en Vercel: se vuelve a agregar
    await addAll(env, f, row.domain);
    r = await inspect(env, f, row.domain);
    if (!r) throw new Error('el dominio no quedó agregado');
  }
  await db.checked(row, r.active, r.records);
}

async function addAll(env: DomainEnv, f: typeof fetch, domain: string) {
  const v = api(env, f);
  const info = await v.add(domain);
  // Con el dominio principal también se atiende www, que lleva al mismo sitio.
  if (info.apexName === domain) {
    try {
      await v.add(`www.${domain}`, domain);
    } catch (e) {
      if (!(e instanceof DomainError)) throw e; // www en otra página: se deja
    }
  }
}

function ready(env: DomainEnv) {
  if (!env.token || !env.project) {
    throw new DomainError('Conectar dominios todavía no está disponible. Escríbenos a hola@ercada.com.');
  }
}

export async function status(env: DomainEnv, f: typeof fetch, db: DomainDb, userId: string) {
  const row = await db.mine(userId);
  const last = row?.checked_at ? Date.parse(row.checked_at) : 0;
  if (!row || !env.token || Date.now() - last < 10_000) return view(row);
  try {
    await check(env, f, db, row);
  } catch (e) {
    console.error('dominio', row.domain, e);
    return view(row); // se muestra lo último que se supo
  }
  return view(await db.mine(userId));
}

export async function save(env: DomainEnv, f: typeof fetch, db: DomainDb, userId: string, input: unknown) {
  ready(env);
  if (!await db.isAgency(userId)) {
    throw new DomainError('Solo las inmobiliarias activas pueden conectar un dominio.');
  }
  const domain = cleanDomain(input);
  const old = await db.mine(userId);
  if (old?.domain === domain) return await status(env, f, db, userId);
  if (old && Date.now() - Date.parse(old.changed_at) < 30_000) {
    throw new DomainError('Espera unos segundos antes de cambiar otra vez el dominio.');
  }
  if (await db.taken(domain, userId)) {
    throw new DomainError('Ese dominio ya lo está usando otra inmobiliaria. Si es tuyo, escríbenos a hola@ercada.com.');
  }
  if (!old && await db.count() >= MAX_DOMAINS) {
    throw new DomainError('En este momento no podemos conectar más dominios. Escríbenos a hola@ercada.com.');
  }
  await addAll(env, f, domain);
  const r = await inspect(env, f, domain);
  if (!r) throw new Error('el dominio no quedó agregado');
  await db.claim(userId, domain, r.records);
  if (old) await api(env, f).remove(old.domain).catch((e) => console.error('quitar', old.domain, e));
  const row = await db.mine(userId);
  if (row && r.active) await db.checked(row, true, r.records);
  return view(await db.mine(userId));
}

export async function remove(env: DomainEnv, f: typeof fetch, db: DomainDb, userId: string) {
  ready(env);
  const row = await db.mine(userId);
  if (row) {
    await api(env, f).remove(row.domain);
    await db.remove(userId);
  }
  return view(null);
}

/** Tarea de cada 10 minutos: activa los que ya apuntan y suelta los abandonados. */
export async function sync(env: DomainEnv, f: typeof fetch, db: DomainDb) {
  if (!env.token) return { ok: false };
  for (const row of await db.expired()) {
    try {
      await api(env, f).remove(row.domain);
      await db.remove(row.owner_id);
    } catch (e) {
      console.error('vencido', row.domain, e);
    }
  }
  for (const row of await db.due()) {
    try {
      await check(env, f, db, row);
    } catch (e) {
      console.error('dominio', row.domain, e);
    }
  }
  return { ok: true };
}
