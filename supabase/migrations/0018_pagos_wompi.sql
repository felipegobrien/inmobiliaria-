-- =============================================================
-- Pagos con Wompi. El plan de pago solo lo activa el servidor
-- cuando Wompi confirma; el dueño ya no puede destacarse solo.
-- =============================================================

create table if not exists payments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references profiles(id) on delete set null,
  property_id uuid references properties(id) on delete set null,
  plan_id     text not null references plans(id),
  amount      bigint not null check (amount > 0),   -- pesos
  reference   text not null unique,
  method      text not null,
  wompi_id    text,
  status      text not null default 'PENDING',
  applied_at  timestamptz,                          -- cuándo se activó el plan
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists idx_payments_user on payments (user_id, created_at desc);

-- Cada quien ve sus pagos y el administrador todos. Nadie escribe desde la app.
alter table payments enable row level security;
drop policy if exists "ver mis pagos" on payments;
create policy "ver mis pagos" on payments
  for select using (user_id = auth.uid() or is_admin());

-- Registra lo que informa Wompi y, si está aprobado, activa el plan una sola vez.
create or replace function apply_payment(
  p_reference text, p_wompi_id text, p_status text,
  p_amount_in_cents bigint, p_currency text
) returns text
language plpgsql security definer
set search_path = public
as $$
declare
  pay payments%rowtype;
  pl  plans%rowtype;
begin
  select * into pay from payments where reference = p_reference for update;
  if not found then return 'NOT_FOUND'; end if;
  if pay.applied_at is not null then return pay.status; end if;

  if p_amount_in_cents is distinct from pay.amount * 100
     or p_currency is distinct from 'COP' then
    return 'MISMATCH';
  end if;

  update payments
     set status = p_status, wompi_id = p_wompi_id, updated_at = now(),
         applied_at = case when p_status = 'APPROVED' then now() end
   where id = pay.id;

  if p_status = 'APPROVED' then
    select * into pl from plans where id = pay.plan_id;
    update properties
       set status = 'activo',
           plan = pl.id,
           featured = pl.is_featured,
           featured_at = case when pl.is_featured then now() end,
           published_at = now(),
           -- Si ya tenía este plan vigente, los días se suman.
           expires_at = case when plan = pl.id and expires_at > now()
                             then expires_at else now() end
                        + make_interval(days => pl.duration_days)
     where id = pay.property_id;
  end if;
  return p_status;
end;
$$;
revoke all on function apply_payment(text, text, text, bigint, text) from public, anon, authenticated;
grant execute on function apply_payment(text, text, text, bigint, text) to service_role;

-- El dueño solo puede usar el plan gratis (o la promo de inmobiliarias).
create or replace function protect_property_plan()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  promo boolean;
  days  integer;
begin
  -- Sin usuario = servidor o panel de Supabase.
  if auth.uid() is null or is_admin() then return new; end if;

  -- Edición normal: el plan y el vencimiento quedan como estaban.
  if tg_op = 'UPDATE' and new.plan = old.plan
     and (new.expires_at is null or new.expires_at <= old.expires_at) then
    new.featured := old.featured;
    new.featured_at := old.featured_at;
    new.expires_at := old.expires_at;
    return new;
  end if;

  select exists (
    select 1 from profiles
     where id = auth.uid() and role = 'inmobiliaria' and agency_promo_until > now()
  ) into promo;

  if promo and new.plan = 'destacado' then
    new.featured := true;
    new.featured_at := now();
  elsif tg_op = 'UPDATE' and new.plan <> 'estandar' then
    -- Un plan de pago solo lo activa apply_payment.
    new.plan := old.plan;
    new.featured := old.featured;
    new.featured_at := old.featured_at;
    new.expires_at := old.expires_at;
    return new;
  else
    new.plan := 'estandar';
    new.featured := false;
    new.featured_at := null;
  end if;

  select duration_days into days from plans where id = new.plan;
  new.expires_at := now() + make_interval(days => coalesce(days, 30));
  return new;
end;
$$;

drop trigger if exists trg_protect_property_plan on properties;
create trigger trg_protect_property_plan
  before insert or update on properties
  for each row execute function protect_property_plan();
