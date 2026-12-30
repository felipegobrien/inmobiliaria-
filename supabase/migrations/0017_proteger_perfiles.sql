-- Solo un administrador puede cambiar el rol, el bloqueo, la verificación o la
-- promo de una cuenta. Antes cada usuario podía editar esos campos en su perfil.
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
     or new.agency_promo_until is distinct from old.agency_promo_until then
    raise exception 'No tienes permiso para cambiar esos datos.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile on profiles;
create trigger trg_protect_profile
  before update on profiles
  for each row execute function protect_profile_fields();
