-- Cada 5 minutos, si hay pagos pendientes, le pide al servidor que los revise en
-- Wompi. Reemplaza la URL de eventos, que la cuenta de Wompi usa en otro proyecto.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('ercada-revisar-pagos', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://ebdvhdcjwdpabhnkbhjd.supabase.co/functions/v1/wompi',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{"action": "sync"}'::jsonb
  )
  where exists (
    select 1 from public.payments
    where status = 'PENDING' and wompi_id is not null
      and created_at > now() - interval '3 days'
  );
$$);
