-- Personalización de la página de cada inmobiliaria: tema, color, foto y textos.
-- Sin fila, la página usa el tema "portada" con los textos por defecto.
create table if not exists agency_sites (
  owner_id      uuid primary key references profiles(id) on delete cascade,
  theme         text not null default 'portada'
    check (theme in ('clasico', 'portada', 'elegante', 'nocturno', 'vibrante', 'catalogo')),
  color         text check (color ~ '^#[0-9a-f]{6}$'),      -- null = el del tema
  -- Solo fotos subidas aquí: así nadie carga contenido de otros sitios.
  cover_url     text check (length(cover_url) <= 400 and cover_url ~
    '^https://ebdvhdcjwdpabhnkbhjd\.supabase\.co/storage/v1/object/public/property-images/[A-Za-z0-9/_.-]+$'),
  title         text check (length(title) <= 80),
  intro         text check (length(intro) <= 160),
  about         text check (length(about) <= 1000),
  show_search   boolean not null default true,
  show_about    boolean not null default true,
  show_whatsapp boolean not null default true,
  updated_at    timestamptz not null default now()
);

alter table agency_sites enable row level security;

drop policy if exists "pagina de inmobiliaria publica" on agency_sites;
create policy "pagina de inmobiliaria publica"
  on agency_sites for select using (true);

drop policy if exists "crear mi pagina" on agency_sites;
create policy "crear mi pagina"
  on agency_sites for insert with check (
    owner_id = auth.uid()
    and exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'inmobiliaria')
  );

drop policy if exists "editar mi pagina" on agency_sites;
create policy "editar mi pagina"
  on agency_sites for update using (owner_id = auth.uid())
  with check (
    owner_id = auth.uid()
    and exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'inmobiliaria')
  );
