-- =====================================================================
-- 12. Academia ampliada: teléfono del alumno, clases privadas 1 a 1,
--     material y grabaciones de cada clase, reseñas, talleres grabados,
--     membresía, saldo a favor y soporte con chat.
-- Ejecútalo en Supabase → SQL Editor. Se puede ejecutar varias veces: no borra datos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 12.1 Teléfono del alumno (se pide al registrarse y se puede editar en «Mi cuenta»).
-- ---------------------------------------------------------------------
alter table public.perfiles add column if not exists telefono text;
grant update (nombre, acepta_novedades, pais, experiencia, intereses, acepta_terminos_en, telefono) on public.perfiles to authenticated;

create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.perfiles (id, nombre, correo, acepta_terminos_en, acepta_novedades, telefono)
  values (
    new.id,
    coalesce(nullif(meta->>'nombre', ''), nullif(meta->>'full_name', ''), nullif(meta->>'name', ''), split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    case when meta->>'acepta_terminos' = 'true' then now() end,
    coalesce(meta->>'acepta_novedades' = 'true', false),
    nullif(left(trim(coalesce(meta->>'telefono', '')), 30), '')
  )
  on conflict (id) do nothing;
  return new;
end $$;
revoke all on function public.crear_perfil() from public, anon, authenticated;

-- Cuentas creadas antes de ejecutar este script que ya escribieron su teléfono al registrarse.
update public.perfiles p set telefono = nullif(left(trim(u.raw_user_meta_data->>'telefono'), 30), '')
from auth.users u where u.id = p.id and p.telefono is null and coalesce(u.raw_user_meta_data->>'telefono', '') <> '';

-- La lista de alumnos de la administración incluye el teléfono.
drop function if exists public.admin_alumnos(text, text, date, date);
create or replace function public.admin_alumnos(
  p_busqueda text default null, p_nivel text default null, p_desde date default null, p_hasta date default null
)
returns table (
  id uuid, nombre text, correo text, rol text, creado_en timestamptz, acepta_novedades boolean,
  pais text, experiencia text, intereses text, telefono text,
  primer_nivel text, primer_puntaje smallint, primer_por_categoria jsonb,
  ultimo_nivel text, ultimo_puntaje smallint, retos_completos bigint, ultimo_reto timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  return query
  select p.id, p.nombre, p.correo, p.rol, p.creado_en, p.acepta_novedades, p.pais, p.experiencia, p.intereses, p.telefono,
         pri.nivel, pri.puntaje, pri.por_categoria,
         ult.nivel, ult.puntaje,
         (select count(*) from reto_intentos i where i.usuario_id = p.id and i.completo),
         ult.inicio
  from perfiles p
  left join lateral (select * from reto_intentos i where i.usuario_id = p.id and i.completo order by i.inicio asc limit 1) pri on true
  left join lateral (select * from reto_intentos i where i.usuario_id = p.id and i.completo order by i.inicio desc limit 1) ult on true
  where (p_busqueda is null or p.nombre ilike '%' || p_busqueda || '%' or p.correo ilike '%' || p_busqueda || '%' or coalesce(p.telefono, '') ilike '%' || p_busqueda || '%')
    and (p_nivel is null or pri.nivel = p_nivel or (p_nivel = 'Sin reto' and pri.nivel is null))
    and (p_desde is null or p.creado_en >= p_desde)
    and (p_hasta is null or p.creado_en < p_hasta + 1)
  order by p.creado_en desc;
end $$;
revoke all on function public.admin_alumnos(text, text, date, date) from public, anon;
grant execute on function public.admin_alumnos(text, text, date, date) to authenticated;

-- ---------------------------------------------------------------------
-- 12.2 Clases privadas 1 a 1. Cada clase es un evento «privado» de un solo cupo:
--      usa la misma sala de Zoom, recordatorios, material y grabaciones que los talleres.
--      Solo la ven la administración y la persona para quien es.
-- ---------------------------------------------------------------------
alter table public.eventos_privados add column if not exists privada boolean not null default false;
alter table public.inscripciones add column if not exists credito_centavos integer not null default 0;

create table if not exists public.clases_privadas (
  evento_id     uuid primary key references public.eventos_privados (id) on delete cascade,
  usuario_id    uuid references auth.users (id) on delete set null,
  correo        text not null,
  nombre        text not null default '',
  tema          text not null default '',
  duracion_min  integer not null default 60 check (duracion_min between 15 and 600),
  solicitud_id  uuid,
  creado_en     timestamptz not null default now()
);
create index if not exists clases_privadas_usuario_idx on public.clases_privadas (usuario_id);
create index if not exists clases_privadas_correo_idx on public.clases_privadas (correo);
alter table public.clases_privadas enable row level security;
drop policy if exists clases_privadas_leer on public.clases_privadas;
create policy clases_privadas_leer on public.clases_privadas for select to authenticated
  using (usuario_id = auth.uid() or correo = lower(coalesce(auth.jwt()->>'email', '')) or public.es_admin());
drop policy if exists clases_privadas_admin on public.clases_privadas;
create policy clases_privadas_admin on public.clases_privadas for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.clases_privadas from anon;
grant select, insert, update, delete on public.clases_privadas to authenticated;
grant all on public.clases_privadas to service_role;

-- Los eventos privados (clases 1 a 1) solo los ve su alumno y la administración.
drop policy if exists eventos_leer on public.eventos_privados;
create policy eventos_leer on public.eventos_privados for select to authenticated using (
  public.es_admin() or (visible and (not privada or exists (
    select 1 from public.clases_privadas c
    where c.evento_id = eventos_privados.id and (c.usuario_id = auth.uid() or c.correo = lower(coalesce(auth.jwt()->>'email', '')))
  )))
);

-- Solicitudes de clase privada que envían los alumnos desde su portal.
create table if not exists public.solicitudes_privadas (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null references auth.users (id) on delete cascade,
  nombre          text not null default '',
  correo          text not null,
  telefono        text,
  tema            text not null default '',
  disponibilidad  text not null default '',
  zona            text not null default '',
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'programada', 'descartada')),
  evento_id       uuid references public.eventos_privados (id) on delete set null,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);
create index if not exists solicitudes_privadas_estado_idx on public.solicitudes_privadas (estado, creado_en desc);
alter table public.solicitudes_privadas enable row level security;
drop policy if exists solicitudes_leer on public.solicitudes_privadas;
create policy solicitudes_leer on public.solicitudes_privadas for select to authenticated
  using (usuario_id = auth.uid() or public.es_admin());
revoke all on public.solicitudes_privadas from anon;
grant select on public.solicitudes_privadas to authenticated;
grant all on public.solicitudes_privadas to service_role;

-- ---------------------------------------------------------------------
-- 12.3 Talleres grabados (evergreen): video corto editado + PDF, con pago único.
--      El enlace del video y los archivos solo los entrega el servidor a quien tiene acceso.
-- ---------------------------------------------------------------------
create table if not exists public.talleres (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  titulo           text not null,
  resumen          text not null default '',
  contenido        text not null default '',
  portada          text not null default '',
  video_url        text not null default '',
  video_ruta       text not null default '',
  duracion         text not null default '',
  precio_centavos  integer not null default 0 check (precio_centavos >= 0),
  acceso           text not null default 'venta' check (acceso in ('venta', 'miembros', 'gratis')),
  visible          boolean not null default false,
  orden            integer not null default 0,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now()
);
alter table public.talleres enable row level security;
drop policy if exists talleres_admin on public.talleres;
create policy talleres_admin on public.talleres for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.talleres from anon;
grant select, insert, update, delete on public.talleres to authenticated;
grant all on public.talleres to service_role;

create table if not exists public.compras_talleres (
  id                 uuid primary key default gen_random_uuid(),
  taller_id          uuid not null references public.talleres (id) on delete cascade,
  usuario_id         uuid references auth.users (id) on delete set null,
  correo             text not null,
  nombre             text not null default '',
  estado             text not null default 'pendiente' check (estado in ('pendiente', 'pagada', 'cancelada', 'reembolsada')),
  monto_centavos     integer not null default 0,
  credito_centavos   integer not null default 0,
  stripe_session_id  text unique,
  stripe_pago_id     text,
  creado_en          timestamptz not null default now(),
  pagado_en          timestamptz,
  actualizado_en     timestamptz not null default now()
);
create index if not exists compras_talleres_usuario_idx on public.compras_talleres (usuario_id, estado);
create unique index if not exists compras_talleres_pagada_idx on public.compras_talleres (taller_id, usuario_id) where estado = 'pagada';
alter table public.compras_talleres enable row level security;
drop policy if exists compras_talleres_leer on public.compras_talleres;
create policy compras_talleres_leer on public.compras_talleres for select to authenticated
  using (usuario_id = auth.uid() or public.es_admin());
revoke all on public.compras_talleres from anon;
grant select on public.compras_talleres to authenticated;
grant all on public.compras_talleres to service_role;

-- Marca una compra de taller como pagada. Devuelve true solo la primera vez (para enviar los correos una vez).
create or replace function public.confirmar_compra_taller(p_compra uuid, p_session text, p_pago text, p_monto integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  update public.compras_talleres
  set estado = 'pagada', pagado_en = now(), stripe_session_id = coalesce(p_session, stripe_session_id),
      stripe_pago_id = coalesce(p_pago, stripe_pago_id), monto_centavos = coalesce(p_monto, monto_centavos), actualizado_en = now()
  where id = p_compra and estado = 'pendiente'
  returning true into v_ok;
  return coalesce(v_ok, false);
end $$;
revoke all on function public.confirmar_compra_taller(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.confirmar_compra_taller(uuid, text, text, integer) to service_role;

-- ---------------------------------------------------------------------
-- 12.4 Material (PDF) y grabaciones de cada clase.
-- ---------------------------------------------------------------------
create table if not exists public.materiales (
  id              uuid primary key default gen_random_uuid(),
  evento_id       uuid references public.eventos_privados (id) on delete cascade,
  taller_id       uuid references public.talleres (id) on delete cascade,
  titulo          text not null default '',
  ruta            text not null,
  nombre_archivo  text not null default '',
  tamano          bigint,
  orden           integer not null default 0,
  creado_en       timestamptz not null default now(),
  check (evento_id is not null or taller_id is not null)
);
create index if not exists materiales_evento_idx on public.materiales (evento_id);
create index if not exists materiales_taller_idx on public.materiales (taller_id);
alter table public.materiales enable row level security;
drop policy if exists materiales_admin on public.materiales;
create policy materiales_admin on public.materiales for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.materiales from anon;
grant select, insert, update, delete on public.materiales to authenticated;
grant all on public.materiales to service_role;

-- Grabaciones: de la nube de Zoom (se reproducen dentro de la web) o un enlace (YouTube, Vimeo…).
create table if not exists public.grabaciones (
  id             uuid primary key default gen_random_uuid(),
  evento_id      uuid not null references public.eventos_privados (id) on delete cascade,
  titulo         text not null default '',
  origen         text not null default 'zoom' check (origen in ('zoom', 'enlace')),
  reunion_uuid   text,
  archivo_id     text,
  enlace         text not null default '',
  clave          text not null default '',
  inicio         timestamptz,
  duracion_min   integer,
  visible        boolean not null default true,
  creado_en      timestamptz not null default now()
);
create index if not exists grabaciones_evento_idx on public.grabaciones (evento_id);
create unique index if not exists grabaciones_archivo_idx on public.grabaciones (evento_id, archivo_id) where archivo_id is not null;
alter table public.grabaciones enable row level security;
drop policy if exists grabaciones_admin on public.grabaciones;
create policy grabaciones_admin on public.grabaciones for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.grabaciones from anon;
grant select, insert, update, delete on public.grabaciones to authenticated;
grant all on public.grabaciones to service_role;

-- Archivos de clases y talleres (PDF y videos): espacio privado. Sube la administración;
-- los alumnos los descargan con enlaces temporales que da el servidor después de comprobar su acceso.
insert into storage.buckets (id, name, public) values ('materiales', 'materiales', false)
on conflict (id) do update set public = false;
drop policy if exists materiales_ver on storage.objects;
create policy materiales_ver on storage.objects for select to authenticated
  using (bucket_id = 'materiales' and public.es_admin());
drop policy if exists materiales_subir on storage.objects;
create policy materiales_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'materiales' and public.es_admin());
drop policy if exists materiales_cambiar on storage.objects;
create policy materiales_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'materiales' and public.es_admin());
drop policy if exists materiales_borrar on storage.objects;
create policy materiales_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'materiales' and public.es_admin());

-- ---------------------------------------------------------------------
-- 12.5 Reseñas de las clases y talleres (con archivos adjuntos), aprobadas por la administración.
-- ---------------------------------------------------------------------
create table if not exists public.resenas (
  id            uuid primary key default gen_random_uuid(),
  usuario_id    uuid references auth.users (id) on delete cascade,
  evento_id     uuid references public.eventos_privados (id) on delete set null,
  taller_id     uuid references public.talleres (id) on delete set null,
  nombre        text not null default '',
  calificacion  smallint not null check (calificacion between 1 and 5),
  texto         text not null default '' check (char_length(texto) <= 3000),
  adjuntos      jsonb not null default '[]'::jsonb,
  estado        text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  creado_en     timestamptz not null default now(),
  revisado_en   timestamptz
);
create index if not exists resenas_estado_idx on public.resenas (estado, creado_en desc);
create unique index if not exists resenas_evento_unica on public.resenas (usuario_id, evento_id) where evento_id is not null;
create unique index if not exists resenas_taller_unica on public.resenas (usuario_id, taller_id) where taller_id is not null;
alter table public.resenas enable row level security;
drop policy if exists resenas_leer on public.resenas;
create policy resenas_leer on public.resenas for select to authenticated
  using (estado = 'aprobada' or usuario_id = auth.uid() or public.es_admin());
revoke all on public.resenas from anon;
grant select on public.resenas to authenticated;
grant all on public.resenas to service_role;

-- Adjuntos de las reseñas: espacio privado. Cada alumno sube solo a su carpeta (imágenes o PDF de hasta 5 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resenas', 'resenas', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
drop policy if exists resenas_subir on storage.objects;
create policy resenas_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'resenas' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists resenas_ver on storage.objects;
create policy resenas_ver on storage.objects for select to authenticated
  using (bucket_id = 'resenas' and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin()));
drop policy if exists resenas_borrar on storage.objects;
create policy resenas_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'resenas' and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin()));

-- ---------------------------------------------------------------------
-- 12.6 Membresía: ajustes editables (precio, beneficios, % de descuento) y miembros.
-- ---------------------------------------------------------------------
create table if not exists public.ajustes (
  clave           text primary key,
  valor           jsonb not null default '{}'::jsonb,
  actualizado_en  timestamptz not null default now()
);
alter table public.ajustes enable row level security;
drop policy if exists ajustes_leer on public.ajustes;
create policy ajustes_leer on public.ajustes for select using (true);
drop policy if exists ajustes_admin on public.ajustes;
create policy ajustes_admin on public.ajustes for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
grant select on public.ajustes to anon, authenticated;
grant insert, update, delete on public.ajustes to authenticated;
grant all on public.ajustes to service_role;

create table if not exists public.membresias (
  id                     uuid primary key default gen_random_uuid(),
  usuario_id             uuid not null unique references auth.users (id) on delete cascade,
  correo                 text not null,
  nombre                 text not null default '',
  estado                 text not null default 'activa' check (estado in ('pendiente', 'activa', 'cancelada', 'vencida')),
  origen                 text not null default 'stripe' check (origen in ('stripe', 'manual', 'youtube')),
  vence_en               timestamptz,
  cancelar_al_final      boolean not null default false,
  stripe_cliente_id      text,
  stripe_suscripcion_id  text unique,
  nota                   text not null default '',
  creado_en              timestamptz not null default now(),
  actualizado_en         timestamptz not null default now()
);
alter table public.membresias enable row level security;
drop policy if exists membresias_leer on public.membresias;
create policy membresias_leer on public.membresias for select to authenticated
  using (usuario_id = auth.uid() or public.es_admin());
revoke all on public.membresias from anon;
grant select on public.membresias to authenticated;
grant all on public.membresias to service_role;

-- ---------------------------------------------------------------------
-- 12.7 Saldo a favor (créditos): se da en lugar de una devolución y se usa en cualquier compra.
-- ---------------------------------------------------------------------
create table if not exists public.creditos (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null references auth.users (id) on delete cascade,
  monto_centavos  integer not null check (monto_centavos <> 0),
  tipo            text not null check (tipo in ('abono', 'uso', 'reintegro', 'ajuste')),
  motivo          text not null default '',
  referencia      text,
  creado_por      uuid,
  creado_en       timestamptz not null default now()
);
create index if not exists creditos_usuario_idx on public.creditos (usuario_id, creado_en desc);
create unique index if not exists creditos_uso_unico on public.creditos (referencia) where tipo = 'uso';
create unique index if not exists creditos_reintegro_unico on public.creditos (referencia) where tipo = 'reintegro';
alter table public.creditos enable row level security;
drop policy if exists creditos_leer on public.creditos;
create policy creditos_leer on public.creditos for select to authenticated
  using (usuario_id = auth.uid() or public.es_admin());
revoke all on public.creditos from anon;
grant select on public.creditos to authenticated;
grant all on public.creditos to service_role;

-- Usa saldo en una compra (hasta p_monto). Bloquea al alumno para que dos compras a la vez
-- no gasten el mismo saldo. Devuelve cuánto se usó. Solo la usa el servidor.
create or replace function public.usar_credito(p_usuario uuid, p_monto integer, p_motivo text, p_referencia text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_saldo integer; v_usar integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('credito:' || p_usuario::text, 0));
  select coalesce(sum(monto_centavos), 0) into v_saldo from public.creditos where usuario_id = p_usuario;
  v_usar := least(v_saldo, greatest(p_monto, 0));
  if v_usar <= 0 then return 0; end if;
  insert into public.creditos (usuario_id, monto_centavos, tipo, motivo, referencia)
  values (p_usuario, -v_usar, 'uso', left(p_motivo, 300), p_referencia);
  return v_usar;
end $$;

-- Devuelve el saldo usado en una compra que no se completó (una sola vez por compra).
create or replace function public.reintegrar_credito(p_referencia text, p_motivo text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_monto integer;
begin
  insert into public.creditos (usuario_id, monto_centavos, tipo, motivo, referencia)
  select usuario_id, -monto_centavos, 'reintegro', left(p_motivo, 300), p_referencia
  from public.creditos where referencia = p_referencia and tipo = 'uso'
  on conflict (referencia) where tipo = 'reintegro' do nothing
  returning monto_centavos into v_monto;
  return coalesce(v_monto, 0);
end $$;
revoke all on function public.usar_credito(uuid, integer, text, text) from public, anon, authenticated;
revoke all on function public.reintegrar_credito(text, text) from public, anon, authenticated;
grant execute on function public.usar_credito(uuid, integer, text, text) to service_role;
grant execute on function public.reintegrar_credito(text, text) to service_role;

-- ---------------------------------------------------------------------
-- 12.8 Soporte técnico: tickets con chat. Cada respuesta avisa por correo;
--      al cerrar el ticket, el chat queda solo para leer.
-- ---------------------------------------------------------------------
create table if not exists public.tickets (
  id              uuid primary key default gen_random_uuid(),
  numero          bigint generated always as identity,
  usuario_id      uuid references auth.users (id) on delete cascade,
  correo          text not null,
  nombre          text not null default '',
  asunto          text not null check (char_length(asunto) between 1 and 160),
  categoria       text not null default 'otro' check (categoria in ('pago', 'acceso', 'clase', 'reembolso', 'otro')),
  estado          text not null default 'abierto' check (estado in ('abierto', 'respondido', 'cerrado')),
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  cerrado_en      timestamptz
);
create index if not exists tickets_usuario_idx on public.tickets (usuario_id, actualizado_en desc);
create index if not exists tickets_estado_idx on public.tickets (estado, actualizado_en desc);
alter table public.tickets enable row level security;
drop policy if exists tickets_leer on public.tickets;
create policy tickets_leer on public.tickets for select to authenticated
  using (usuario_id = auth.uid() or public.es_admin());
revoke all on public.tickets from anon;
grant select on public.tickets to authenticated;
grant all on public.tickets to service_role;

create table if not exists public.tickets_mensajes (
  id         uuid primary key default gen_random_uuid(),
  ticket_id  uuid not null references public.tickets (id) on delete cascade,
  autor      text not null check (autor in ('alumno', 'soporte')),
  autor_id   uuid,
  texto      text not null check (char_length(texto) between 1 and 5000),
  creado_en  timestamptz not null default now()
);
create index if not exists tickets_mensajes_ticket_idx on public.tickets_mensajes (ticket_id, creado_en);
alter table public.tickets_mensajes enable row level security;
drop policy if exists tickets_mensajes_leer on public.tickets_mensajes;
create policy tickets_mensajes_leer on public.tickets_mensajes for select to authenticated
  using (exists (select 1 from public.tickets t where t.id = ticket_id and (t.usuario_id = auth.uid() or public.es_admin())));
revoke all on public.tickets_mensajes from anon;
grant select on public.tickets_mensajes to authenticated;
grant all on public.tickets_mensajes to service_role;

-- Fin de la sección 12.
