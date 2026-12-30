-- Avisos por correo de lo que pasa en el sitio. Los disparadores solo dejan el
-- aviso en la cola; la función "avisos" lo envía y, si falla, se reintenta.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists email_outbox (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null,
  ref_id      uuid not null,            -- fila que originó el aviso
  user_id     uuid references profiles(id) on delete cascade,
  data        jsonb not null default '{}',   -- se borra al enviar
  attempts    integer not null default 0,
  last_error  text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  unique (kind, ref_id)
);
create index if not exists idx_email_outbox_created on email_outbox (created_at);
-- Sin políticas: solo el servidor la lee y la escribe.
alter table email_outbox enable row level security;
revoke all on email_outbox from anon, authenticated;

create or replace function send_pending_emails()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if exists (select 1 from email_outbox
              where sent_at is null and attempts < 5
                and created_at > now() - interval '1 day') then
    perform net.http_post(
      url := 'https://ebdvhdcjwdpabhnkbhjd.supabase.co/functions/v1/avisos',
      -- Clave pública de la app (rol anon): la función exige una para responder.
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
        'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImViZHZoZGNqd2RwYWJobmtiaGpkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIyNjUwNjAsImV4cCI6MjA5Nzg0MTA2MH0.4RKwnmEdUr0xEayWQI9fsgxJIW6co6DVGY5PgbnSP3o'),
      body := '{}'::jsonb
    );
  end if;
end;
$$;

-- Un problema con los correos nunca debe impedir lo que hace la persona.
create or replace function queue_email(p_kind text, p_ref uuid, p_user uuid, p_data jsonb)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  -- Topes diarios, para que nadie agote el cupo de correos llenando formularios.
  if p_kind = 'interesado' and (
       select count(*) from email_outbox
        where kind = p_kind and created_at > now() - interval '1 day') >= 40 then
    return;
  end if;
  if p_kind in ('registro', 'contacto', 'publicacion', 'denuncia') and (
       select count(*) from email_outbox
        where kind in ('registro', 'contacto', 'publicacion', 'denuncia')
          and created_at > now() - interval '1 day') >= 40 then
    return;
  end if;
  insert into email_outbox (kind, ref_id, user_id, data)
  values (p_kind, p_ref, p_user, jsonb_strip_nulls(p_data))
  on conflict do nothing;
  -- El registro sale con la tarea de cada 5 minutos: el teléfono llega después.
  if p_kind <> 'registro' then perform send_pending_emails(); end if;
exception when others then
  raise warning 'avisos: %', sqlerrm;
end;
$$;
revoke all on function send_pending_emails() from public, anon, authenticated;
revoke all on function queue_email(text, uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function queue_agency_emails()
returns trigger language plpgsql security definer set search_path = public
as $$
declare d jsonb := jsonb_build_object('company', new.company);
begin
  if tg_op = 'INSERT' then
    perform queue_email('solicitud', new.id, new.user_id, d || jsonb_build_object(
      'phone', new.phone, 'city', new.city, 'nit', new.nit, 'website', new.website));
    perform queue_email('recibida', new.id, new.user_id, d);
  elsif new.status is distinct from old.status and new.status in ('aprobada', 'rechazada') then
    perform queue_email(new.status, new.id, new.user_id, d);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_queue_agency_emails on agency_requests;
create trigger trg_queue_agency_emails
  after insert or update of status on agency_requests
  for each row execute function queue_agency_emails();

create or replace function queue_signup_email()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  perform queue_email('registro', new.id, new.id, jsonb_build_object('name', new.full_name));
  return new;
end;
$$;
drop trigger if exists trg_queue_signup_email on profiles;
create trigger trg_queue_signup_email
  after insert on profiles
  for each row execute function queue_signup_email();

create or replace function queue_inquiry_emails()
returns trigger language plpgsql security definer set search_path = public
as $$
declare p record; d jsonb;
begin
  select pr.id, pr.owner_id, pr.title, pr.code, pr.city into p
    from properties pr where pr.id = new.property_id;
  -- El dueño mirando su propio inmueble no es un contacto.
  if p.owner_id is null or p.owner_id = new.sender_id then return new; end if;
  -- La misma persona en el mismo inmueble avisa una vez al día, y máximo 10.
  if exists (select 1 from inquiries i
              where i.property_id = new.property_id and i.id <> new.id
                and i.created_at > now() - interval '1 day'
                and (i.phone = new.phone or i.sender_id = new.sender_id))
     or (select count(*) from inquiries i
          where i.property_id = new.property_id
            and i.created_at > now() - interval '1 day') > 10 then
    return new;
  end if;
  d := jsonb_build_object('property_id', p.id, 'title', p.title, 'code', p.code,
                          'city', p.city, 'name', new.name);
  perform queue_email('interesado', new.id, p.owner_id, d || jsonb_build_object(
    'phone', new.phone, 'email', new.email, 'message', new.message));
  perform queue_email('contacto', new.id, p.owner_id, d);
  return new;
end;
$$;
drop trigger if exists trg_queue_inquiry_emails on inquiries;
create trigger trg_queue_inquiry_emails
  after insert on inquiries
  for each row execute function queue_inquiry_emails();

create or replace function queue_property_email()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.status = 'activo' and (tg_op = 'INSERT' or old.status is distinct from 'activo') then
    perform queue_email('publicacion', new.id, new.owner_id, jsonb_build_object(
      'property_id', new.id, 'title', new.title, 'code', new.code, 'city', new.city,
      'price', new.price));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_queue_property_email on properties;
create trigger trg_queue_property_email
  after insert or update of status on properties
  for each row execute function queue_property_email();

create or replace function queue_payment_email()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.applied_at is not null and old.applied_at is null then
    perform queue_email('pago', new.id, new.user_id, coalesce((
      select jsonb_build_object('property_id', p.id, 'title', p.title, 'code', p.code)
        from properties p where p.id = new.property_id
    ), '{}') || jsonb_build_object('price', new.amount, 'reference', new.reference));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_queue_payment_email on payments;
create trigger trg_queue_payment_email
  after update on payments
  for each row execute function queue_payment_email();

create or replace function queue_report_email()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  perform queue_email('denuncia', new.id, null, coalesce((
    select jsonb_build_object('property_id', p.id, 'title', p.title, 'code', p.code)
      from properties p where p.id = new.property_id
  ), '{}') || jsonb_build_object('reason', new.reason, 'message', new.details));
  return new;
end;
$$;
drop trigger if exists trg_queue_report_email on property_reports;
create trigger trg_queue_report_email
  after insert on property_reports
  for each row execute function queue_report_email();

select cron.schedule('ercada-avisos', '*/5 * * * *', 'select public.send_pending_emails()');
-- Los avisos no enviados no guardan datos personales para siempre.
select cron.schedule('ercada-avisos-limpieza', '17 8 * * *',
  $$delete from public.email_outbox where created_at < now() - interval '30 days'$$);
