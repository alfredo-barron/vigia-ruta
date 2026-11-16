-- =========================================================
--  VIGÍA Ruta · Base de datos en Supabase
--  Cópialo completo en Supabase → SQL Editor → New query → Run
-- =========================================================

-- 1) TABLAS ------------------------------------------------

-- Un renglón por camión. El celular del chofer lo actualiza cada pocos segundos.
create table if not exists public.unidades (
  id             text primary key,          -- U07, U12, U15 (los de js/config.js)
  nombre         text,
  ruta           text,
  color          text,
  chofer         text,
  lat            double precision,          -- latitud GPS
  lon            double precision,          -- longitud GPS
  vel            integer,                   -- km/h
  prec           integer,                   -- precisión del GPS en metros
  ts             bigint,                    -- última señal (milisegundos)
  estado         text default 'fuera'
                 check (estado in ('en_ruta','lleno','averia','fuera')),
  colonia        text,                      -- colonia donde está recogiendo
  retraso_hasta  bigint default 0,          -- hasta cuándo dura el retraso por camión lleno
  atendidas      jsonb default '{}'::jsonb, -- colonias marcadas como atendidas hoy
  simulado       boolean default false,
  inicio         bigint
);

-- Reportes que mandan los vecinos.
create table if not exists public.reportes (
  id           uuid primary key default gen_random_uuid(),
  ts           bigint not null,
  colonia      text not null,
  tipo         text not null check (tipo in ('No pasó','Dejó basura','Acumulación','No respetó horario')),
  descripcion  text check (char_length(descripcion) <= 300),
  foto         text,                        -- foto reducida (texto base64)
  estado       text not null default 'Nuevo' check (estado in ('Nuevo','En atención','Resuelto')),
  lat          double precision,
  lon          double precision,
  creado       timestamptz default now()
);

-- Respuestas a "¿Pasó el camión?" y calificaciones.
create table if not exists public.confirmaciones (
  id         uuid primary key default gen_random_uuid(),
  ts         bigint not null,
  colonia    text,
  unidad     text,
  paso       boolean not null,
  estrellas  integer default 0 check (estrellas between 0 and 5),
  creado     timestamptz default now()
);

create index if not exists reportes_ts_idx on public.reportes (ts desc);
create index if not exists confirmaciones_ts_idx on public.confirmaciones (ts desc);

-- 2) PERMISOS (Row Level Security) -------------------------
-- La app usa la llave pública (anon). Estas reglas dicen qué puede hacer.
-- ⚠️ Son reglas de PROTOTIPO: cualquiera con la dirección de la app puede escribir.
--    En una versión real, choferes y panel iniciarían sesión (Supabase Auth).

alter table public.unidades       enable row level security;
alter table public.reportes       enable row level security;
alter table public.confirmaciones enable row level security;

grant select, insert, update on public.unidades       to anon, authenticated;
grant select, insert, update on public.reportes       to anon, authenticated;
grant select, insert         on public.confirmaciones to anon, authenticated;

drop policy if exists "leer unidades"      on public.unidades;
drop policy if exists "crear unidades"     on public.unidades;
drop policy if exists "mover unidades"     on public.unidades;
drop policy if exists "leer reportes"      on public.reportes;
drop policy if exists "crear reportes"     on public.reportes;
drop policy if exists "atender reportes"   on public.reportes;
drop policy if exists "leer confirmaciones"  on public.confirmaciones;
drop policy if exists "crear confirmaciones" on public.confirmaciones;

create policy "leer unidades"  on public.unidades for select using (true);
create policy "crear unidades" on public.unidades for insert with check (true);
create policy "mover unidades" on public.unidades for update using (true) with check (true);

create policy "leer reportes"    on public.reportes for select using (true);
create policy "crear reportes"   on public.reportes for insert with check (estado = 'Nuevo');
create policy "atender reportes" on public.reportes for update using (true) with check (true);

create policy "leer confirmaciones"  on public.confirmaciones for select using (true);
create policy "crear confirmaciones" on public.confirmaciones for insert with check (true);

-- 3) TIEMPO REAL -------------------------------------------
-- Para que los cambios lleguen al instante a todos los celulares.
do $$
begin
  begin alter publication supabase_realtime add table public.unidades;       exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.reportes;       exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.confirmaciones; exception when duplicate_object then null; end;
end $$;

-- 4) CONSULTAS ÚTILES (opcional, para el reporte del proyecto) ----
-- Reportes por colonia:
--   select colonia, count(*) from reportes group by colonia order by 2 desc;
-- Calificación promedio por día:
--   select to_timestamp(ts/1000)::date as dia, round(avg(estrellas) filter (where estrellas>0),1) as promedio,
--          count(*) filter (where paso) as si_paso, count(*) filter (where not paso) as no_paso
--   from confirmaciones group by 1 order by 1 desc;
-- Borrar todo para empezar de cero:
--   truncate unidades, reportes, confirmaciones;
