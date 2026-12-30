-- Con la carga desde Excel, una inmobiliaria publica muchos inmuebles seguidos:
-- el aviso interno "publicacion" también queda en 3 al día por persona, para que
-- no agote el cupo de los demás avisos.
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
  if p_kind in ('publicado', 'publicacion') and (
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
