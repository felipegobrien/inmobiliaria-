-- Dominio propio, conectado por la misma inmobiliaria desde la web o la app.
-- La función "dominios" escribe aquí; profiles.agency_domain (el que usa la
-- página) solo se llena cuando el dominio ya funciona.
create table if not exists agency_domains (
  owner_id    uuid primary key references profiles(id) on delete cascade,
  domain      text not null unique check (domain = lower(domain)),
  status      text not null default 'pendiente' check (status in ('pendiente', 'activo')),
  records     jsonb not null default '[]',
  changed_at  timestamptz not null default now(),
  checked_at  timestamptz
);
alter table agency_domains enable row level security;
revoke all on agency_domains from anon, authenticated;
grant select on agency_domains to authenticated;
drop policy if exists "ver mi dominio" on agency_domains;
create policy "ver mi dominio" on agency_domains for select using (owner_id = auth.uid());

create or replace function apply_agency_domain()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op <> 'INSERT' and old.status = 'activo'
     and (tg_op = 'DELETE' or new.status <> 'activo' or new.domain <> old.domain) then
    update profiles set agency_domain = null
     where id = old.owner_id and lower(agency_domain) = old.domain;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.status = 'activo' and (tg_op = 'INSERT' or old.status <> 'activo' or new.domain <> old.domain) then
    update profiles set agency_domain = new.domain where id = new.owner_id;
    perform queue_email('dominio', md5(new.owner_id::text || new.domain)::uuid, new.owner_id,
                        jsonb_build_object('domain', new.domain));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_apply_agency_domain on agency_domains;
create trigger trg_apply_agency_domain
  after insert or update or delete on agency_domains
  for each row execute function apply_agency_domain();

-- El dominio ya no se escribe a mano en el perfil: podría apuntar a la página
-- de otro o dejar el enlace sin funcionar.
create or replace function protect_profile_fields()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  -- Sin usuario = panel de Supabase o servidor.
  if auth.uid() is null or is_admin() then
    return new;
  end if;
  if new.role is distinct from old.role
     or new.blocked is distinct from old.blocked
     or new.verified is distinct from old.verified
     or new.agency_domain is distinct from old.agency_domain
     or new.agency_promo_until is distinct from old.agency_promo_until then
    raise exception 'No tienes permiso para cambiar esos datos.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function sync_agency_domains()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if exists (select 1 from agency_domains
              where status = 'pendiente' or checked_at < now() - interval '1 day') then
    perform net.http_post(
      url := 'https://ebdvhdcjwdpabhnkbhjd.supabase.co/functions/v1/dominios',
      -- Clave pública de la app (rol anon): la función exige una para responder.
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
        'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImViZHZoZGNqd2RwYWJobmtiaGpkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIyNjUwNjAsImV4cCI6MjA5Nzg0MTA2MH0.4RKwnmEdUr0xEayWQI9fsgxJIW6co6DVGY5PgbnSP3o'),
      body := '{"action":"sync"}'::jsonb
    );
  end if;
end;
$$;
revoke all on function sync_agency_domains() from public, anon, authenticated;
select cron.schedule('ercada-dominios', '*/10 * * * *', 'select public.sync_agency_domains()');
