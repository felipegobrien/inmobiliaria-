-- Registro de inmobiliarias: logo y web en la solicitud, una sola solicitud
-- activa por cuenta y datos de contacto copiados al perfil al aprobar.
alter table agency_requests add column if not exists logo_url text;
alter table agency_requests add column if not exists website  text;
alter table profiles        add column if not exists city     text;

create or replace function check_agency_request()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  -- Toda solicitud entra pendiente; solo un administrador cambia su estado.
  new.status := 'pendiente';
  -- Dos envíos seguidos de la misma cuenta esperan su turno aquí.
  perform 1 from profiles where id = new.user_id for update;
  if exists (select 1 from profiles where id = new.user_id and role = 'inmobiliaria') then
    raise exception 'Tu cuenta ya es de inmobiliaria.' using errcode = 'P0001';
  end if;
  if exists (select 1 from agency_requests
              where user_id = new.user_id and status = 'pendiente') then
    raise exception 'Ya tienes una solicitud en revisión.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_check_agency_request on agency_requests;
create trigger trg_check_agency_request
  before insert on agency_requests
  for each row execute function check_agency_request();

create or replace function apply_agency_approval()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  -- El teléfono de la solicitud es el de contacto de la inmobiliaria.
  update profiles set
    whatsapp   = coalesce(nullif(trim(new.phone), ''), whatsapp),
    phone      = coalesce(nullif(trim(phone), ''), nullif(trim(new.phone), '')),
    city       = coalesce(nullif(trim(new.city), ''), city),
    bio        = coalesce(nullif(trim(bio), ''), nullif(trim(new.description), '')),
    avatar_url = coalesce(nullif(new.logo_url, ''), avatar_url)
  where id = new.user_id;

  -- Con la promo activa, lo que ya había publicado gratis queda destacado.
  if exists (select 1 from app_settings
              where key = 'agency_promo_enabled' and value = 'true') then
    update properties set
      plan = 'destacado', featured = true, featured_at = now(),
      expires_at = greatest(expires_at, now() + interval '30 days')
    where owner_id = new.user_id and status = 'activo' and plan = 'estandar';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_apply_agency_approval on agency_requests;
create trigger trg_apply_agency_approval
  after update of status on agency_requests
  for each row
  when (new.status = 'aprobada' and old.status is distinct from 'aprobada')
  execute function apply_agency_approval();
