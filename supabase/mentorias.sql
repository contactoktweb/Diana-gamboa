-- =====================================================================
-- 13. Mentorías 1:1 (evolución de las clases privadas 1 a 1).
--     Cuestionario ampliado, etapas del proceso, observaciones privadas,
--     sesión inicial de evaluación, propuestas personalizadas y clases numeradas.
-- Ejecútalo en Supabase → SQL Editor. Se puede ejecutar varias veces: no borra datos.
-- Requiere haber ejecutado antes academia-ampliada.sql (tablas solicitudes_privadas y clases_privadas).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 13.1 Cuestionario ampliado y etapa de cada solicitud.
-- ---------------------------------------------------------------------
alter table public.solicitudes_privadas add column if not exists experiencia_tiempo text not null default '';
alter table public.solicitudes_privadas add column if not exists nivel text not null default '';
alter table public.solicitudes_privadas add column if not exists instrumentos text[] not null default '{}';
alter table public.solicitudes_privadas add column if not exists operativa text not null default '';
alter table public.solicitudes_privadas add column if not exists plataformas text not null default '';
alter table public.solicitudes_privadas add column if not exists areas text[] not null default '{}';
alter table public.solicitudes_privadas add column if not exists areas_otro text not null default '';
alter table public.solicitudes_privadas add column if not exists dificultad text not null default '';
alter table public.solicitudes_privadas add column if not exists objetivo text not null default '';
alter table public.solicitudes_privadas add column if not exists autonomia text not null default '';
alter table public.solicitudes_privadas add column if not exists cuestionario_completo boolean not null default false;
-- Etapa del proceso (la ve el alumno). «estado» se conserva para lo que ya existía.
alter table public.solicitudes_privadas add column if not exists etapa text not null default 'recibida';
alter table public.solicitudes_privadas drop constraint if exists solicitudes_privadas_etapa_check;
alter table public.solicitudes_privadas add constraint solicitudes_privadas_etapa_check
  check (etapa in ('recibida', 'evaluacion', 'informacion', 'aprobada', 'propuesta', 'contratada', 'finalizada', 'cerrada'));
-- Información adicional que pide Diana y la respuesta del alumno.
alter table public.solicitudes_privadas add column if not exists info_pedida text not null default '';
alter table public.solicitudes_privadas add column if not exists info_respuesta text not null default '';
-- Sesión inicial de evaluación (un evento privado de un cupo) y confirmación del horario.
alter table public.solicitudes_privadas add column if not exists sesion_evento_id uuid references public.eventos_privados (id) on delete set null;
alter table public.solicitudes_privadas add column if not exists horario_confirmado_en timestamptz;
alter table public.solicitudes_privadas add column if not exists otro_horario text not null default '';
alter table public.solicitudes_privadas add column if not exists motivo_cierre text not null default '';

-- Solicitudes que ya existían: se conservan todas.
-- Las programadas en el sistema anterior quedan como historial; las descartadas, cerradas.
update public.solicitudes_privadas set etapa = 'finalizada' where estado = 'programada' and etapa = 'recibida' and not cuestionario_completo and sesion_evento_id is null;
update public.solicitudes_privadas set etapa = 'cerrada' where estado = 'descartada' and etapa = 'recibida';
-- Evitar duplicados: si un alumno tenía varias solicitudes en revisión, queda activa la más reciente.
update public.solicitudes_privadas s set etapa = 'cerrada', estado = 'descartada', motivo_cierre = 'Unida a tu solicitud más reciente.'
where s.etapa in ('recibida', 'evaluacion', 'informacion') and exists (
  select 1 from public.solicitudes_privadas o
  where o.usuario_id = s.usuario_id and o.id <> s.id and o.etapa in ('recibida', 'evaluacion', 'informacion') and o.creado_en > s.creado_en
);
create index if not exists solicitudes_privadas_etapa_idx on public.solicitudes_privadas (etapa, creado_en desc);
-- Una sola solicitud activa por alumno.
create unique index if not exists solicitudes_privadas_activa_unica on public.solicitudes_privadas (usuario_id)
  where etapa not in ('finalizada', 'cerrada');

-- ---------------------------------------------------------------------
-- 13.2 Observaciones privadas de la administración (el alumno nunca las ve).
-- ---------------------------------------------------------------------
create table if not exists public.mentoria_notas (
  id            uuid primary key default gen_random_uuid(),
  solicitud_id  uuid not null references public.solicitudes_privadas (id) on delete cascade,
  texto         text not null check (char_length(texto) between 1 and 5000),
  creado_en     timestamptz not null default now()
);
create index if not exists mentoria_notas_solicitud_idx on public.mentoria_notas (solicitud_id, creado_en desc);
alter table public.mentoria_notas enable row level security;
drop policy if exists mentoria_notas_admin on public.mentoria_notas;
create policy mentoria_notas_admin on public.mentoria_notas for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.mentoria_notas from anon;
grant select, insert, update, delete on public.mentoria_notas to authenticated;
grant all on public.mentoria_notas to service_role;

-- ---------------------------------------------------------------------
-- 13.3 Propuestas personalizadas de formación.
-- ---------------------------------------------------------------------
create table if not exists public.mentoria_propuestas (
  id               uuid primary key default gen_random_uuid(),
  solicitud_id     uuid not null references public.solicitudes_privadas (id) on delete cascade,
  programa         text not null default '',
  objetivo         text not null default '',
  contenidos       text not null default '',
  num_clases       integer not null default 1 check (num_clases between 1 and 100),
  duracion_min     integer not null default 60 check (duracion_min between 15 and 600),
  precio_centavos  integer not null default 0 check (precio_centavos >= 0),
  pdf_ruta         text,
  pdf_nombre       text,
  enlace_pago      text not null default '',
  estado           text not null default 'enviada' check (estado in ('enviada', 'aceptada', 'pagada', 'rechazada', 'retirada')),
  respondida_en    timestamptz,
  pagada_en        timestamptz,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);
create index if not exists mentoria_propuestas_solicitud_idx on public.mentoria_propuestas (solicitud_id, creado_en desc);
alter table public.mentoria_propuestas enable row level security;
drop policy if exists mentoria_propuestas_leer on public.mentoria_propuestas;
create policy mentoria_propuestas_leer on public.mentoria_propuestas for select to authenticated using (
  public.es_admin() or exists (select 1 from public.solicitudes_privadas s where s.id = solicitud_id and s.usuario_id = auth.uid())
);
drop policy if exists mentoria_propuestas_admin on public.mentoria_propuestas;
create policy mentoria_propuestas_admin on public.mentoria_propuestas for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.mentoria_propuestas from anon;
grant select, insert, update, delete on public.mentoria_propuestas to authenticated;
grant all on public.mentoria_propuestas to service_role;

-- ---------------------------------------------------------------------
-- 13.4 Clases de cada mentoría: tipo, número y estado.
-- ---------------------------------------------------------------------
alter table public.clases_privadas add column if not exists tipo text not null default 'clase';
alter table public.clases_privadas drop constraint if exists clases_privadas_tipo_check;
alter table public.clases_privadas add constraint clases_privadas_tipo_check check (tipo in ('clase', 'sesion_inicial'));
alter table public.clases_privadas add column if not exists numero integer;
alter table public.clases_privadas add column if not exists cancelada boolean not null default false;
create index if not exists clases_privadas_solicitud_idx on public.clases_privadas (solicitud_id);

-- Fin de la sección 13.
