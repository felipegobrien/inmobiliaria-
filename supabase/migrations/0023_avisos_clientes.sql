-- Cuatro avisos más, para los clientes: bienvenida, inmueble publicado,
-- inmueble por vencer y recibo del pago.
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
  if p_kind in ('bienvenida', 'publicado', 'porvencer') and (
       select count(*) from email_outbox
        where kind = p_kind and created_at > now() - interval '1 day') >= 20 then
    return;
  end if;
  -- Quien sube muchos inmuebles el mismo día no recibe un correo por cada uno.
  if p_kind = 'publicado' and (
       select count(*) from email_outbox
        where kind = p_kind and user_id = p_user
          and created_at > now() - interval '1 day') >= 3 then
    return;
  end if;
  insert into email_outbox (kind, ref_id, user_id, data)
  values (p_kind, p_ref, p_user, jsonb_strip_nulls(p_data))
  on conflict do nothing;
  -- Estos salen con la tarea de cada 5 minutos: el teléfono y las fotos llegan
  -- un momento después.
  if p_kind not in ('registro', 'publicacion', 'publicado', 'bienvenida', 'porvencer') then
    perform send_pending_emails();
  end if;
exception when others then
  raise warning 'avisos: %', sqlerrm;
end;
$$;

create or replace function queue_property_email()
returns trigger language plpgsql security definer set search_path = public
as $$
declare d jsonb;
begin
  if new.status = 'activo' and (tg_op = 'INSERT' or old.status is distinct from 'activo') then
    d := jsonb_build_object('property_id', new.id, 'title', new.title, 'code', new.code,
                            'city', new.city, 'price', new.price);
    perform queue_email('publicacion', new.id, new.owner_id, d);
    perform queue_email('publicado', new.id, new.owner_id, d);
  end if;
  return new;
end;
$$;

create or replace function queue_payment_email()
returns trigger language plpgsql security definer set search_path = public
as $$
declare d jsonb;
begin
  if new.applied_at is not null and old.applied_at is null then
    d := coalesce((
      select jsonb_build_object('property_id', p.id, 'title', p.title, 'code', p.code)
        from properties p where p.id = new.property_id
    ), '{}') || jsonb_build_object('price', new.amount, 'reference', new.reference);
    perform queue_email('pago', new.id, new.user_id, d);
    perform queue_email('recibo', new.id, new.user_id,
                        d || jsonb_build_object('date', new.applied_at));
  end if;
  return new;
end;
$$;

-- La bienvenida espera a que la persona confirme su correo.
create or replace function queue_welcome_emails()
returns void language plpgsql security definer set search_path = public
as $$
declare u record;
begin
  for u in
    select p.id, p.full_name from auth.users a join profiles p on p.id = a.id
     where a.email_confirmed_at > now() - interval '1 day'
       and a.created_at > now() - interval '7 days'
       and not exists (select 1 from email_outbox e
                        where e.kind = 'bienvenida' and e.ref_id = p.id)
  loop
    perform queue_email('bienvenida', u.id, u.id, jsonb_build_object('name', u.full_name));
  end loop;
end;
$$;

-- Tres días antes: un solo correo por persona, con todos los que vencen ese día.
create or replace function queue_expiry_emails()
returns void language plpgsql security definer set search_path = public
as $$
declare o record; due date := (now() at time zone 'America/Bogota')::date + 3;
begin
  for o in
    select p.owner_id, count(*) n,
           (array_agg(p.title order by p.expires_at, p.id))[1:10] titles,
           (array_agg(jsonb_build_object('property_id', p.id, 'title', p.title,
             'code', p.code, 'city', p.city)))[1] one
      from properties p
     where p.status = 'activo' and not p.is_demo and p.owner_id is not null
       and (p.expires_at at time zone 'America/Bogota')::date = due
     group by p.owner_id
  loop
    perform queue_email('porvencer', md5(o.owner_id::text || due)::uuid, o.owner_id,
      jsonb_build_object('due', due, 'count', o.n)
      || case when o.n = 1 then o.one else jsonb_build_object('titles', o.titles) end);
  end loop;
  perform send_pending_emails();
end;
$$;
revoke all on function queue_welcome_emails() from public, anon, authenticated;
revoke all on function queue_expiry_emails() from public, anon, authenticated;

select cron.schedule('ercada-avisos', '*/5 * * * *',
  'select public.queue_welcome_emails(); select public.send_pending_emails()');
-- 9 a. m. en Colombia.
select cron.schedule('ercada-vencimientos', '0 14 * * *', 'select public.queue_expiry_emails()');
