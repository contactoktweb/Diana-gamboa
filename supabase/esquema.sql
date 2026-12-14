-- =====================================================================
--  Academia Diana Gamboa · Estructura de la base de datos (Supabase)
--
--  Cómo usarlo: en Supabase → SQL Editor → New query, pegar todo este
--  archivo y pulsar «Run». Se puede ejecutar varias veces sin problema:
--  no borra datos y deja todo en su versión más reciente.
--
--  Contiene:
--   1. Perfiles de alumnos y administradores (ligados a las cuentas).
--   2. Contenido editable de la web (+ historial de cambios).
--   3. Resultados de «El Reto de la Gráfica».
--   4. Eventos de uso (secciones visitadas y descargas).
--   5. Funciones para el panel de administración.
--   6. Almacenamiento de archivos (logos, fotos y PDF).
--   7. Seguridad: cada alumno solo ve lo suyo; la administración ve todo.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Perfiles
-- ---------------------------------------------------------------------
create table if not exists public.perfiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  nombre              text not null default '',
  correo              text not null default '',
  rol                 text not null default 'alumno' check (rol in ('alumno', 'admin', 'moderador')),
  acepta_terminos_en  timestamptz,
  acepta_novedades    boolean not null default false,
  pais                text,
  experiencia         text,
  intereses           text,
  creado_en           timestamptz not null default now(),
  actualizado_en      timestamptz not null default now()
);
create index if not exists perfiles_creado_en_idx on public.perfiles (creado_en);
alter table public.perfiles enable row level security;

-- ¿La persona que hace la consulta es administradora?
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'admin');
$$;

-- Al crear una cuenta (correo o Google) se crea su perfil automáticamente.
create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.perfiles (id, nombre, correo, acepta_terminos_en, acepta_novedades)
  values (
    new.id,
    coalesce(nullif(meta->>'nombre', ''), nullif(meta->>'full_name', ''), nullif(meta->>'name', ''), split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    case when meta->>'acepta_terminos' = 'true' then now() end,
    coalesce(meta->>'acepta_novedades' = 'true', false)
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

-- Cuentas creadas antes de ejecutar este script: se les crea su perfil.
insert into public.perfiles (id, nombre, correo)
select u.id,
       coalesce(nullif(u.raw_user_meta_data->>'nombre', ''), nullif(u.raw_user_meta_data->>'full_name', ''), split_part(coalesce(u.email, ''), '@', 1)),
       coalesce(u.email, '')
from auth.users u
on conflict (id) do nothing;

-- Si el alumno cambia su correo, el perfil se actualiza.
create or replace function public.sincronizar_correo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update public.perfiles set correo = coalesce(new.email, ''), actualizado_en = now() where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists al_cambiar_correo on auth.users;
create trigger al_cambiar_correo after update of email on auth.users
  for each row execute function public.sincronizar_correo();

drop policy if exists perfiles_leer on public.perfiles;
create policy perfiles_leer on public.perfiles for select
  using (id = auth.uid() or public.es_admin());

drop policy if exists perfiles_editar on public.perfiles;
create policy perfiles_editar on public.perfiles for update
  using (id = auth.uid() or public.es_admin())
  with check (id = auth.uid() or public.es_admin());

-- Un alumno solo puede cambiar estos datos de su perfil (nunca su rol).
revoke update on public.perfiles from anon, authenticated;
grant update (nombre, acepta_novedades, pais, experiencia, intereses, acepta_terminos_en) on public.perfiles to authenticated;

-- ---------------------------------------------------------------------
-- 2. Contenido editable de la web
--    Una fila por sección (global, inicio, sobre, portal…). Los campos que
--    no estén guardados aquí usan el texto original incluido en la web.
-- ---------------------------------------------------------------------
create table if not exists public.contenido (
  seccion          text primary key,
  datos            jsonb not null default '{}'::jsonb,
  actualizado_en   timestamptz not null default now(),
  actualizado_por  uuid references auth.users (id) on delete set null
);
alter table public.contenido enable row level security;

create table if not exists public.contenido_historial (
  id            bigint generated always as identity primary key,
  seccion       text not null,
  datos         jsonb not null,
  guardado_en   timestamptz not null default now(),
  guardado_por  uuid references auth.users (id) on delete set null
);
create index if not exists contenido_historial_idx on public.contenido_historial (seccion, guardado_en desc);
alter table public.contenido_historial enable row level security;

-- Antes de cada cambio se guarda la versión anterior (para poder restaurarla).
create or replace function public.guardar_historial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    insert into public.contenido_historial (seccion, datos, guardado_en, guardado_por)
    values (old.seccion, old.datos, old.actualizado_en, old.actualizado_por);
  elsif tg_op = 'DELETE' then
    insert into public.contenido_historial (seccion, datos, guardado_en, guardado_por)
    values (old.seccion, old.datos, old.actualizado_en, old.actualizado_por);
    return old;
  end if;
  new.actualizado_en := now();
  new.actualizado_por := auth.uid();
  return new;
end $$;

drop trigger if exists contenido_historial_trg on public.contenido;
create trigger contenido_historial_trg before update or delete on public.contenido
  for each row execute function public.guardar_historial();

drop policy if exists contenido_leer on public.contenido;
create policy contenido_leer on public.contenido for select using (true);

drop policy if exists contenido_admin on public.contenido;
create policy contenido_admin on public.contenido for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

drop policy if exists historial_admin on public.contenido_historial;
create policy historial_admin on public.contenido_historial for select to authenticated
  using (public.es_admin());

-- ---------------------------------------------------------------------
-- 3. El Reto de la Gráfica
-- ---------------------------------------------------------------------
create table if not exists public.reto_intentos (
  id              uuid primary key,
  usuario_id      uuid references auth.users (id) on delete cascade,
  version         smallint not null default 0,
  experiencia     text,
  inicio          timestamptz not null default now(),
  fin             timestamptz,
  completo        boolean not null default false,
  puntaje         smallint,
  nivel           text,
  por_categoria   jsonb,
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now()
);
create index if not exists reto_intentos_usuario_idx on public.reto_intentos (usuario_id, inicio);
create index if not exists reto_intentos_inicio_idx on public.reto_intentos (inicio);
alter table public.reto_intentos enable row level security;

create table if not exists public.reto_respuestas (
  intento_id              uuid not null references public.reto_intentos (id) on delete cascade,
  item                    text not null,
  categoria               text not null check (categoria in ('velas', 'movimiento', 'tendencia', 'niveles', 'medias')),
  acierto_primer_intento  boolean not null,
  intentos                smallint not null,
  creado_en               timestamptz not null default now(),
  primary key (intento_id, item)
);
alter table public.reto_respuestas enable row level security;

drop policy if exists intentos_leer on public.reto_intentos;
create policy intentos_leer on public.reto_intentos for select
  using (usuario_id = auth.uid() or public.es_admin());

drop policy if exists respuestas_leer on public.reto_respuestas;
create policy respuestas_leer on public.reto_respuestas for select
  using (exists (select 1 from public.reto_intentos i where i.id = intento_id and (i.usuario_id = auth.uid() or public.es_admin())));

-- Guarda (o actualiza) un intento completo con sus respuestas. Lo usan
-- visitantes sin cuenta y alumnos; el identificador lo genera el navegador.
create or replace function public.reto_guardar(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_id     uuid := (p->>'id')::uuid;
  v_dueno  uuid;
begin
  if v_id is null then raise exception 'Intento sin identificador'; end if;
  select usuario_id into v_dueno from public.reto_intentos where id = v_id;
  if v_dueno is not null and v_dueno is distinct from auth.uid() then
    raise exception 'No autorizado';
  end if;

  insert into public.reto_intentos (id, usuario_id, version, experiencia, inicio, fin, completo, puntaje, nivel, por_categoria)
  values (
    v_id, auth.uid(),
    coalesce((p->>'version')::smallint, 0),
    left(p->>'experiencia', 120),
    coalesce((p->>'inicio')::timestamptz, now()),
    (p->>'fin')::timestamptz,
    coalesce((p->>'completo')::boolean, false),
    (p->>'puntaje')::smallint,
    left(p->>'nivel', 60),
    p->'porCategoria'
  )
  on conflict (id) do update set
    usuario_id     = coalesce(public.reto_intentos.usuario_id, excluded.usuario_id),
    fin            = excluded.fin,
    completo       = excluded.completo,
    puntaje        = excluded.puntaje,
    nivel          = excluded.nivel,
    por_categoria  = excluded.por_categoria,
    actualizado_en = now();

  insert into public.reto_respuestas (intento_id, item, categoria, acierto_primer_intento, intentos)
  select v_id, left(r->>'item', 80), r->>'categoria', coalesce((r->>'aciertoPrimerIntento')::boolean, false), coalesce((r->>'intentos')::smallint, 1)
  from jsonb_array_elements(coalesce(p->'respuestas', '[]'::jsonb)) as r
  limit 40
  on conflict (intento_id, item) do update set
    acierto_primer_intento = excluded.acierto_primer_intento,
    intentos               = excluded.intentos;
end $$;

-- Al registrarse, los retos hechos como visitante pasan a su cuenta.
create or replace function public.reto_vincular(ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  update public.reto_intentos set usuario_id = auth.uid(), actualizado_en = now()
  where id = any (ids) and usuario_id is null;
end $$;

-- ---------------------------------------------------------------------
-- 4. Eventos de uso (para las estadísticas del panel)
-- ---------------------------------------------------------------------
create table if not exists public.eventos (
  id          bigint generated always as identity primary key,
  usuario_id  uuid references auth.users (id) on delete set null,
  tipo        text not null check (tipo in ('visita', 'descarga')),
  referencia  text not null,
  creado_en   timestamptz not null default now()
);
create index if not exists eventos_tipo_idx on public.eventos (tipo, referencia);
alter table public.eventos enable row level security;

drop policy if exists eventos_admin on public.eventos;
create policy eventos_admin on public.eventos for select to authenticated using (public.es_admin());

create or replace function public.registrar_evento(p_tipo text, p_referencia text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_tipo not in ('visita', 'descarga') or coalesce(p_referencia, '') = '' then return; end if;
  insert into public.eventos (usuario_id, tipo, referencia) values (auth.uid(), p_tipo, left(p_referencia, 120));
end $$;

-- ---------------------------------------------------------------------
-- 5. Funciones del panel de administración
-- ---------------------------------------------------------------------

-- Primer intento completo de cada persona (o de cada visitante): refleja
-- el nivel con el que llegó a la academia.
create or replace view public.reto_primeros with (security_invoker = true) as
  select distinct on (coalesce(usuario_id::text, id::text)) *
  from public.reto_intentos
  where completo
  order by coalesce(usuario_id::text, id::text), inicio;

create or replace function public.admin_resumen()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;

  select jsonb_build_object(
    'alumnos',            (select count(*) from perfiles where rol = 'alumno'),
    'alumnos_7d',         (select count(*) from perfiles where rol = 'alumno' and creado_en > now() - interval '7 days'),
    'alumnos_30d',        (select count(*) from perfiles where rol = 'alumno' and creado_en > now() - interval '30 days'),
    'novedades',          (select count(*) from perfiles where rol = 'alumno' and acepta_novedades),
    'retos_completos',    (select count(*) from reto_intentos where completo),
    'retos_abandonados',  (select count(*) from reto_intentos where not completo and actualizado_en < now() - interval '1 hour'),
    'alumnos_con_reto',   (select count(distinct usuario_id) from reto_intentos where completo and usuario_id is not null),
    'visitantes_con_reto',(select count(*) from reto_intentos where completo and usuario_id is null),
    'niveles', (
      select coalesce(jsonb_object_agg(nivel, n), '{}'::jsonb)
      from (select nivel, count(*) as n from reto_primeros group by nivel) x
    ),
    'categorias', (
      select coalesce(jsonb_object_agg(categoria, jsonb_build_object('aciertos', aciertos, 'total', total)), '{}'::jsonb)
      from (
        select r.categoria, count(*) filter (where r.acierto_primer_intento) as aciertos, count(*) as total
        from reto_respuestas r join reto_primeros p on p.id = r.intento_id
        group by r.categoria
      ) x
    ),
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object('item', item, 'categoria', categoria, 'fallos', fallos, 'total', total) order by fallos::numeric / nullif(total, 0) desc, total desc), '[]'::jsonb)
      from (
        select r.item, r.categoria, count(*) filter (where not r.acierto_primer_intento) as fallos, count(*) as total
        from reto_respuestas r join reto_primeros p on p.id = r.intento_id
        group by r.item, r.categoria
      ) x
    ),
    'experiencia', (
      select coalesce(jsonb_agg(jsonb_build_object('experiencia', experiencia, 'n', n, 'promedio', promedio) order by n desc), '[]'::jsonb)
      from (select coalesce(experiencia, 'Sin respuesta') as experiencia, count(*) as n, round(avg(puntaje), 1) as promedio
            from reto_primeros group by 1) x
    ),
    'visitas', (
      select coalesce(jsonb_agg(jsonb_build_object('referencia', referencia, 'n', n) order by n desc), '[]'::jsonb)
      from (select referencia, count(*) as n from eventos where tipo = 'visita' group by referencia) x
    ),
    'descargas', (
      select coalesce(jsonb_agg(jsonb_build_object('referencia', referencia, 'n', n) order by n desc), '[]'::jsonb)
      from (select referencia, count(*) as n from eventos where tipo = 'descarga' group by referencia) x
    ),
    'registros_semana', (
      select coalesce(jsonb_agg(jsonb_build_object('semana', semana, 'n', n) order by semana), '[]'::jsonb)
      from (
        select to_char(date_trunc('week', creado_en), 'YYYY-MM-DD') as semana, count(*) as n
        from perfiles where rol = 'alumno' and creado_en > now() - interval '12 weeks'
        group by 1
      ) x
    )
  ) into r;
  return r;
end $$;

create or replace function public.admin_alumnos(
  p_busqueda text default null, p_nivel text default null, p_desde date default null, p_hasta date default null
)
returns table (
  id uuid, nombre text, correo text, rol text, creado_en timestamptz, acepta_novedades boolean,
  pais text, experiencia text, intereses text,
  primer_nivel text, primer_puntaje smallint, primer_por_categoria jsonb,
  ultimo_nivel text, ultimo_puntaje smallint, retos_completos bigint, ultimo_reto timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  return query
  select p.id, p.nombre, p.correo, p.rol, p.creado_en, p.acepta_novedades, p.pais, p.experiencia, p.intereses,
         pri.nivel, pri.puntaje, pri.por_categoria,
         ult.nivel, ult.puntaje,
         (select count(*) from reto_intentos i where i.usuario_id = p.id and i.completo),
         ult.inicio
  from perfiles p
  left join lateral (select * from reto_intentos i where i.usuario_id = p.id and i.completo order by i.inicio asc limit 1) pri on true
  left join lateral (select * from reto_intentos i where i.usuario_id = p.id and i.completo order by i.inicio desc limit 1) ult on true
  where (p_busqueda is null or p.nombre ilike '%' || p_busqueda || '%' or p.correo ilike '%' || p_busqueda || '%')
    and (p_nivel is null or pri.nivel = p_nivel or (p_nivel = 'Sin reto' and pri.nivel is null))
    and (p_desde is null or p.creado_en >= p_desde)
    and (p_hasta is null or p.creado_en < p_hasta + 1)
  order by p.creado_en desc;
end $$;

create or replace function public.admin_reto_detalle(p_desde date default null, p_hasta date default null)
returns table (
  intento_id uuid, inicio timestamptz, completo boolean, primer_intento boolean, nombre text, correo text,
  experiencia text, puntaje smallint, nivel text, categoria text, item text, acierto_primer_intento boolean, intentos smallint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  return query
  select i.id, i.inicio, i.completo, exists (select 1 from reto_primeros pr where pr.id = i.id),
         coalesce(p.nombre, 'Visitante'), p.correo, i.experiencia, i.puntaje, i.nivel,
         r.categoria, r.item, r.acierto_primer_intento, r.intentos
  from reto_intentos i
  left join perfiles p on p.id = i.usuario_id
  join reto_respuestas r on r.intento_id = i.id
  where (p_desde is null or i.inicio >= p_desde) and (p_hasta is null or i.inicio < p_hasta + 1)
  order by i.inicio desc, r.creado_en;
end $$;

create or replace function public.admin_cambiar_rol(p_usuario uuid, p_rol text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  if p_rol not in ('alumno', 'admin', 'moderador') then raise exception 'Rol no válido'; end if;
  if p_usuario = auth.uid() and p_rol <> 'admin' then raise exception 'No puedes quitarte tu propio acceso de administración'; end if;
  update perfiles set rol = p_rol, actualizado_en = now() where id = p_usuario;
end $$;

-- Elimina la cuenta de un alumno y todos sus datos (derecho de supresión).
create or replace function public.admin_eliminar_usuario(p_usuario uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  if p_usuario = auth.uid() then raise exception 'No puedes eliminar tu propia cuenta desde aquí'; end if;
  delete from auth.users where id = p_usuario;
end $$;

-- El alumno puede eliminar su propia cuenta desde «Mi cuenta».
create or replace function public.eliminar_mi_cuenta()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- Convierte una cuenta ya registrada en administradora. Solo se puede usar
-- desde el SQL Editor de Supabase:  select public.hacer_admin('correo@ejemplo.com');
create or replace function public.hacer_admin(p_correo text)
returns text language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update perfiles set rol = 'admin', actualizado_en = now() where lower(correo) = lower(p_correo);
  get diagnostics n = row_count;
  if n = 0 then return 'No existe ninguna cuenta con ese correo. Regístrala primero en la web.'; end if;
  return 'Listo: ' || p_correo || ' ya es administradora.';
end $$;

-- ---------------------------------------------------------------------
-- 6. Permisos de las funciones
-- ---------------------------------------------------------------------
revoke all on function public.hacer_admin(text) from public, anon, authenticated;
revoke all on function public.crear_perfil() from public, anon, authenticated;
revoke all on function public.sincronizar_correo() from public, anon, authenticated;
revoke all on function public.guardar_historial() from public, anon, authenticated;

grant execute on function public.es_admin() to anon, authenticated;
grant execute on function public.reto_guardar(jsonb) to anon, authenticated;
grant execute on function public.reto_vincular(uuid[]) to authenticated;
grant execute on function public.registrar_evento(text, text) to anon, authenticated;
grant execute on function public.eliminar_mi_cuenta() to authenticated;
grant execute on function public.admin_resumen() to authenticated;
grant execute on function public.admin_alumnos(text, text, date, date) to authenticated;
grant execute on function public.admin_reto_detalle(date, date) to authenticated;
grant execute on function public.admin_cambiar_rol(uuid, text) to authenticated;
grant execute on function public.admin_eliminar_usuario(uuid) to authenticated;
revoke all on function public.reto_vincular(uuid[]) from anon;
revoke all on function public.eliminar_mi_cuenta() from anon;
revoke all on function public.admin_resumen() from anon;
revoke all on function public.admin_alumnos(text, text, date, date) from anon;
revoke all on function public.admin_reto_detalle(date, date) from anon;
revoke all on function public.admin_cambiar_rol(uuid, text) from anon;
revoke all on function public.admin_eliminar_usuario(uuid) from anon;

-- ---------------------------------------------------------------------
-- 7. Almacenamiento de archivos (bucket público «medios»)
--    Logos, fotos y PDF de la biblioteca. Todos pueden verlos; solo la
--    administración puede subirlos, cambiarlos o borrarlos.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('medios', 'medios', true)
on conflict (id) do update set public = true;

drop policy if exists medios_leer on storage.objects;
create policy medios_leer on storage.objects for select using (bucket_id = 'medios');

drop policy if exists medios_subir on storage.objects;
create policy medios_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'medios' and public.es_admin());

drop policy if exists medios_cambiar on storage.objects;
create policy medios_cambiar on storage.objects for update to authenticated
  using (bucket_id = 'medios' and public.es_admin());

drop policy if exists medios_borrar on storage.objects;
create policy medios_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'medios' and public.es_admin());

-- ---------------------------------------------------------------------
-- 9. Eventos privados con cupos y pago con Stripe.
-- Solo los usuarios con sesión iniciada ven los eventos visibles.
-- Se puede ejecutar varias veces: no borra datos.
-- =====================================================================
create table if not exists public.eventos_privados (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  titulo               text not null,
  subtitulo            text not null default '',
  detalles             text not null default '',
  resumen              text not null default '',
  contenido            text not null default '',
  acceso               text not null default '',
  aviso                text not null default '',
  fecha_tipo           text not null default 'aproximada' check (fecha_tipo in ('exacta', 'aproximada')),
  fecha                date,
  fecha_periodo        text check (fecha_periodo in ('inicio', 'mediados', 'finales')),
  fecha_mes            smallint check (fecha_mes between 1 and 12),
  fecha_anio           smallint check (fecha_anio between 2024 and 2100),
  horario              text not null default '',
  precio_centavos      integer not null default 0 check (precio_centavos >= 0),
  cupos                integer not null default 50 check (cupos between 1 and 10000),
  inscripcion_abierta  boolean not null default true,
  visible              boolean not null default true,
  creado_en            timestamptz not null default now(),
  actualizado_en       timestamptz not null default now()
);
alter table public.eventos_privados enable row level security;

-- Estados: pendiente (pagando, aparta el cupo un tiempo), pagada, preinscrita (sin Stripe activo),
-- espera (lista de espera), cancelada, reembolsada.
create table if not exists public.inscripciones (
  id                 uuid primary key default gen_random_uuid(),
  evento_id          uuid not null references public.eventos_privados (id) on delete cascade,
  usuario_id         uuid references auth.users (id) on delete set null,
  nombre             text not null default '',
  correo             text not null default '',
  estado             text not null,
  expira_en          timestamptz,
  monto_centavos     integer,
  stripe_session_id  text unique,
  stripe_pago_id     text,
  creado_en          timestamptz not null default now(),
  pagado_en          timestamptz,
  actualizado_en     timestamptz not null default now()
);
-- Columnas y estados añadidos después (pago por enlace con comprobante en verificación).
alter table public.inscripciones add column if not exists comprobante text;
alter table public.inscripciones add column if not exists telefono text;
alter table public.inscripciones add column if not exists correo_pago text;
alter table public.eventos_privados add column if not exists enlace_pago text not null default '';
-- Último día (eventos de varios días) y hora de inicio exacta (se muestra en la hora local de cada alumno).
alter table public.eventos_privados add column if not exists fecha_fin date;
alter table public.eventos_privados add column if not exists hora_inicio timestamptz;
alter table public.inscripciones drop constraint if exists inscripciones_estado_check;
alter table public.inscripciones add constraint inscripciones_estado_check
  check (estado in ('pendiente', 'verificacion', 'pagada', 'preinscrita', 'espera', 'cancelada', 'reembolsada'));
create index if not exists inscripciones_evento_idx on public.inscripciones (evento_id, estado);
-- Una sola inscripción activa por persona y evento.
drop index if exists public.inscripciones_activa_idx;
create unique index inscripciones_activa_idx on public.inscripciones (evento_id, usuario_id)
  where estado in ('pendiente', 'verificacion', 'pagada', 'preinscrita', 'espera');
alter table public.inscripciones enable row level security;

drop policy if exists eventos_leer on public.eventos_privados;
create policy eventos_leer on public.eventos_privados for select to authenticated using (visible or public.es_admin());
drop policy if exists eventos_admin on public.eventos_privados;
create policy eventos_admin on public.eventos_privados for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- Cada persona ve solo sus inscripciones; la administración, todas. Las escribe el servidor.
drop policy if exists inscripciones_leer on public.inscripciones;
create policy inscripciones_leer on public.inscripciones for select to authenticated
  using (usuario_id = auth.uid() or public.es_admin());

grant select, insert, update, delete on public.eventos_privados to authenticated;
grant select on public.inscripciones to authenticated;
revoke all on public.eventos_privados, public.inscripciones from anon;
grant all on public.eventos_privados, public.inscripciones to service_role;

-- ¿Quedan cupos? Responde sí o no, sin revelar cuántos.
create or replace function public.evento_hay_cupo(p_evento uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select e.inscripcion_abierta and (
    select count(*) from public.inscripciones i
    where i.evento_id = e.id and (i.estado in ('pagada', 'verificacion') or (i.estado = 'pendiente' and i.expira_en > now()))
  ) < e.cupos
  from public.eventos_privados e where e.id = p_evento and e.visible;
$$;

-- Aparta un cupo mientras la persona paga. Bloquea el evento para que dos personas
-- no se queden a la vez con el último cupo. Solo la usa el servidor.
create or replace function public.reservar_cupo(p_evento uuid, p_usuario uuid, p_nombre text, p_correo text, p_minutos integer default 30)
returns table (resultado text, inscripcion uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_evento  public.eventos_privados%rowtype;
  v_usados  integer;
  v_id      uuid;
begin
  select * into v_evento from public.eventos_privados where id = p_evento for update;
  if not found or not v_evento.visible then return query select 'no_existe'::text, null::uuid; return; end if;
  if exists (select 1 from public.inscripciones where evento_id = p_evento and usuario_id = p_usuario and estado in ('pagada', 'verificacion')) then
    return query select 'ya_inscrito'::text, null::uuid; return;
  end if;
  if not v_evento.inscripcion_abierta then return query select 'cerrado'::text, null::uuid; return; end if;
  -- Un intento de pago anterior sin terminar, la preinscripción o la lista de espera se reemplazan.
  update public.inscripciones set estado = 'cancelada', actualizado_en = now()
  where evento_id = p_evento and usuario_id = p_usuario and estado in ('pendiente', 'preinscrita', 'espera');
  select count(*) into v_usados from public.inscripciones
  where evento_id = p_evento and (estado in ('pagada', 'verificacion') or (estado = 'pendiente' and expira_en > now()));
  if v_usados >= v_evento.cupos then return query select 'agotado'::text, null::uuid; return; end if;
  insert into public.inscripciones (evento_id, usuario_id, nombre, correo, estado, expira_en, monto_centavos)
  values (p_evento, p_usuario, left(p_nombre, 120), lower(left(p_correo, 200)), 'pendiente', now() + make_interval(mins => p_minutos), v_evento.precio_centavos)
  returning id into v_id;
  return query select 'ok'::text, v_id;
end $$;

-- Marca una inscripción como pagada. Devuelve true solo la primera vez (para enviar los correos una vez).
create or replace function public.confirmar_pago(p_inscripcion uuid, p_session text, p_pago text, p_monto integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  update public.inscripciones
  set estado = 'pagada', pagado_en = now(), stripe_session_id = coalesce(p_session, stripe_session_id),
      stripe_pago_id = coalesce(p_pago, stripe_pago_id), monto_centavos = coalesce(p_monto, monto_centavos), actualizado_en = now()
  where id = p_inscripcion and estado <> 'pagada'
  returning true into v_ok;
  return coalesce(v_ok, false);
end $$;

revoke all on function public.reservar_cupo(uuid, uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.confirmar_pago(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.reservar_cupo(uuid, uuid, text, text, integer) to service_role;
grant execute on function public.confirmar_pago(uuid, text, text, integer) to service_role;
grant execute on function public.evento_hay_cupo(uuid) to authenticated;
revoke all on function public.evento_hay_cupo(uuid) from public, anon;

-- ---------------------------------------------------------------------
-- Primer evento: «Antes de Comprar Ese Call o Ese Put». Si ya existe, no se toca.
-- ---------------------------------------------------------------------
insert into public.eventos_privados (slug, titulo, subtitulo, detalles, resumen, contenido, acceso, aviso,
  fecha_tipo, fecha_periodo, fecha_mes, fecha_anio, horario, precio_centavos, cupos, inscripcion_abierta, visible)
values (
  'call-o-put',
  'Antes de Comprar Ese Call o Ese Put',
  'Taller práctico en vivo para escoger mejor tu contrato de opciones.',
  'Nivel intermedio · 2 clases en vivo con Diana Gamboa · Solo 50 cupos',
  'Taller práctico en vivo, de nivel intermedio, para aprender a comparar contratos de opciones y justificar por qué escoges uno y no otro.',
  $txt$## Por qué este taller

Muchos de ustedes me han pedido que hable de opciones. Este taller es para quienes ya operan opciones y quieren escoger mejor su contrato.

Saber hacia dónde puede ir el precio es solo una parte. También importa el contrato que escoges: el strike, el vencimiento, cuánto pagas por entrar y salir, y cómo reacciona ese contrato al movimiento, al tiempo y a la volatilidad.

Dos contratos sobre la misma lectura pueden comportarse de forma muy distinta. En este taller vas a aprender a compararlos y a justificar por qué escoges uno y no otro.

## Para quién es

Este taller no es desde cero. Es para ti si:

- Ya sabes comprar y vender opciones en tu plataforma.
- Conoces qué es un call, un put, el strike y el vencimiento.
- Quieres mejorar la forma en que escoges tus contratos.
- Operas, o quieres operar, opciones en scalping, intradía o swing.

No es para ti si nunca has operado opciones o si buscas señales para copiar.

## Lo que vas a lograr

Al terminar, vas a poder comparar contratos y justificar tu selección según tres cosas: el movimiento que esperas, el tiempo previsto de tu operación y el riesgo que estás dispuesto a asumir.

## Día 1 · Evaluar el contrato antes de entrar

- **El strike:** qué cambia entre un contrato dentro, en o fuera del dinero, y cómo se relaciona con tu lectura de la gráfica.
- **El vencimiento:** cuánto tiempo le das a tu lectura para cumplirse.
- **El spread y la liquidez:** bid y ask, volumen y open interest. Cuánto te cuesta entrar y salir de un contrato.
- **La sensibilidad del contrato:**
  - **Al movimiento del activo:** el delta, una estimación de cuánto podría cambiar el precio de la opción cuando se mueve el activo.
  - **Al tiempo:** el theta, una estimación de cuánto valor podría perder la opción con cada día que pasa.
  - **A la volatilidad:** por qué el precio de una opción puede cambiar cuando cambia la volatilidad implícita, aunque el activo no se mueva mucho.

## Día 2 · Aplicar los criterios según tu operación

Con casos prácticos, comparamos qué contrato tiene más sentido según el tiempo que esperas estar en la operación:

- **Scalping:** movimientos de minutos.
- **Intradía:** movimientos dentro de una misma sesión.
- **Swing:** movimientos de varios días.

No es un curso de tres estrategias completas. Es un taller para aprender a escoger el contrato que encaja con la operación que ya tienes en mente.

## Cómo son las clases

- Dos clases en vivo, conmigo. La plataforma se confirmará antes del taller.
- Trabajamos con capturas de cadenas de opciones y casos preparados de sesiones anteriores del mercado. Las clases no dependen de que el mercado esté abierto: no habrá cotizaciones en tiempo real ni operaciones reales durante el taller.
- Ejercicios de comparación: te voy a pedir que escojas un contrato y expliques por qué.
- Espacio para tus preguntas en cada clase.
- Grabación de las dos clases. El tiempo de acceso se confirmará antes del taller.
- Hoja de chequeo para revisar antes de cada compra.

## Quién te enseña

Soy Diana Gamboa, analista del mercado de valores y educadora. En mi canal Diana Gamboa Momentum enseño a leer el mercado con seguridad y criterio propio. Opero opciones, y en este taller te comparto lo que reviso antes de escoger un contrato.

> Yo no adivino el mercado. Lo leo.

## Preguntas frecuentes

### ¿Necesito saber opciones para tomar este taller?
Sí. Es de nivel intermedio. Necesitas saber comprar y vender opciones en tu plataforma, y conocer qué es un call, un put, el strike y el vencimiento. No vamos a explicar esos temas desde cero.

### ¿Vamos a operar en vivo durante las clases?
No. Trabajamos con capturas de cadenas de opciones y casos preparados de sesiones anteriores. No habrá cotizaciones en tiempo real ni operaciones reales.

### ¿Me vas a dar señales o entradas?
No. Te enseño a evaluar y comparar contratos para que tomes tus propias decisiones con criterio.

### ¿Y si no puedo estar en vivo?
Vas a recibir la grabación de las dos clases en tu portal. El tiempo de acceso se confirmará antes del taller.

### ¿Dónde serán las clases?
La plataforma se confirmará antes del taller. Después de inscribirte, el acceso aparece en tu portal y te llega por correo.

### ¿Hay reembolso?
Sí. Puedes pedir el reembolso total hasta 48 horas antes del inicio de la primera clase. Si cambiamos la fecha del taller y no puedes asistir, también te devolvemos el valor completo. Consulta la [política de reembolsos](/reembolsos).

### ¿Esto es asesoría financiera?
No. Es un taller educativo. No es una recomendación de inversión.$txt$,
  $txt$Gracias por tu confianza. El día de cada clase pulsa «Entrar a la clase» aquí arriba: la clase se abre dentro de la web, sin instalar Zoom. Te enviaremos un recordatorio un día antes y otro el mismo día.

Después de cada clase encontrarás aquí la grabación y la hoja de chequeo.$txt$,
  $txt$Este taller es educativo y no es una recomendación de inversión ni asesoría financiera. Operar opciones tiene alto riesgo y puedes perder el 100% de lo que pagas por un contrato. Los casos que veremos son de sesiones anteriores y se usan solo con fines educativos. Los resultados pasados no garantizan resultados futuros. Cada persona es responsable de sus propias decisiones.$txt$,
  'aproximada', 'finales', 11, 2026,
  'Día 1 y Día 2: fechas por confirmar · Horario por confirmar (hora del Pacífico / hora del Este) · Duración por confirmar',
  9900, 50, true, true
)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------
-- Pago por enlace de Stripe (provisional): la persona avisa que pagó, puede subir
-- su comprobante y la compra queda «en verificación» (aparta el cupo) hasta que
-- la administración la aprueba.
-- ---------------------------------------------------------------------
drop function if exists public.registrar_verificacion(uuid, uuid, text, text, text);
create or replace function public.registrar_verificacion(p_evento uuid, p_usuario uuid, p_nombre text, p_correo text, p_comprobante text,
  p_telefono text default null, p_correo_pago text default null)
returns table (resultado text, inscripcion uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_evento  public.eventos_privados%rowtype;
  v_usados  integer;
  v_id      uuid;
begin
  select * into v_evento from public.eventos_privados where id = p_evento for update;
  if not found or not v_evento.visible then return query select 'no_existe'::text, null::uuid; return; end if;
  if exists (select 1 from public.inscripciones where evento_id = p_evento and usuario_id = p_usuario and estado in ('pagada', 'verificacion')) then
    return query select 'ya_inscrito'::text, null::uuid; return;
  end if;
  update public.inscripciones set estado = 'cancelada', actualizado_en = now()
  where evento_id = p_evento and usuario_id = p_usuario and estado in ('pendiente', 'preinscrita', 'espera');
  select count(*) into v_usados from public.inscripciones
  where evento_id = p_evento and (estado in ('pagada', 'verificacion') or (estado = 'pendiente' and expira_en > now()));
  if v_usados >= v_evento.cupos then return query select 'agotado'::text, null::uuid; return; end if;
  insert into public.inscripciones (evento_id, usuario_id, nombre, correo, estado, monto_centavos, comprobante, telefono, correo_pago)
  values (p_evento, p_usuario, left(p_nombre, 120), lower(left(p_correo, 200)), 'verificacion', v_evento.precio_centavos, nullif(p_comprobante, ''),
          nullif(left(p_telefono, 30), ''), nullif(lower(left(p_correo_pago, 200)), ''))
  returning id into v_id;
  return query select 'ok'::text, v_id;
end $$;
revoke all on function public.registrar_verificacion(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.registrar_verificacion(uuid, uuid, text, text, text, text, text) to service_role;

-- Comprobantes: espacio privado. Solo el servidor los guarda y la administración los ve con enlaces temporales.
insert into storage.buckets (id, name, public) values ('comprobantes', 'comprobantes', false)
on conflict (id) do update set public = false;

-- Valor del taller: US$99.00 (igual al enlace de pago de Stripe).
update public.eventos_privados set precio_centavos = 9900, visible = true
where slug = 'call-o-put' and precio_centavos = 9899;

-- Fechas del taller: sábado 28 y domingo 29 de noviembre de 2026, 2:00 p. m. hora de Nueva York (Este, EST = UTC-5).
-- Solo si aún tiene la fecha aproximada original (no pisa cambios hechos desde la administración).
update public.eventos_privados set
  fecha_tipo = 'exacta', fecha = '2026-11-28', fecha_fin = '2026-11-29',
  fecha_periodo = null, fecha_mes = null, fecha_anio = null,
  hora_inicio = '2026-11-28 14:00:00-05',
  horario = '2:00 p. m. hora de Nueva York (hora del Este) · Duración por confirmar'
where slug = 'call-o-put' and fecha_tipo = 'aproximada';

-- Fin. Siguiente paso: registrar la cuenta de Diana en la web y ejecutar
--   select public.hacer_admin('correo-de-diana@ejemplo.com');

-- =====================================================================
-- 10. Sala de clase con Zoom, recordatorios automáticos y pagos solo con Stripe.
-- =====================================================================

-- Datos de la reunión de Zoom de cada evento. Tabla aparte para que ningún alumno
-- pueda leer el número ni el código: el servidor solo se los da a quien pagó.
create table if not exists public.eventos_zoom (
  evento_id       uuid primary key references public.eventos_privados (id) on delete cascade,
  reunion         text not null check (reunion ~ '^[0-9]{9,12}$'),
  clave           text not null default '',
  actualizado_en  timestamptz not null default now()
);
alter table public.eventos_zoom enable row level security;
drop policy if exists eventos_zoom_admin on public.eventos_zoom;
create policy eventos_zoom_admin on public.eventos_zoom for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
revoke all on public.eventos_zoom from anon;
grant select, insert, update, delete on public.eventos_zoom to authenticated;
grant all on public.eventos_zoom to service_role;

-- Recordatorios ya enviados (uno por evento y tipo: la víspera y cada día de clase).
-- Evita que un recordatorio se envíe dos veces.
create table if not exists public.recordatorios_enviados (
  evento_id  uuid not null references public.eventos_privados (id) on delete cascade,
  clave      text not null,
  enviados   integer not null default 0,
  fallidos   integer not null default 0,
  manual     boolean not null default false,
  creado_en  timestamptz not null default now(),
  primary key (evento_id, clave)
);
alter table public.recordatorios_enviados enable row level security;
drop policy if exists recordatorios_admin on public.recordatorios_enviados;
create policy recordatorios_admin on public.recordatorios_enviados for select to authenticated using (public.es_admin());
revoke all on public.recordatorios_enviados from anon;
grant select on public.recordatorios_enviados to authenticated;
grant all on public.recordatorios_enviados to service_role;

-- Cada evento puede apagar sus recordatorios automáticos.
alter table public.eventos_privados add column if not exists recordatorios boolean not null default true;

-- El grupo de noviembre ya no usa su enlace de pago provisional (está agotado).
update public.eventos_privados set enlace_pago = '' where slug = 'call-o-put' and enlace_pago <> '';

-- Texto de acceso del primer taller: ahora la clase se abre dentro de la web (solo si aún tiene el texto original).
update public.eventos_privados set acceso = replace(acceso,
  'Gracias por inscribirte. Antes del taller publicaremos aquí el enlace de las clases en vivo y te lo enviaremos por correo.',
  'Gracias por tu confianza. El día de cada clase pulsa «Entrar a la clase» aquí arriba: la clase se abre dentro de la web, sin instalar Zoom. Te enviaremos un recordatorio un día antes y otro el mismo día.')
where slug = 'call-o-put' and acceso like 'Gracias por inscribirte. Antes del taller publicaremos%';

-- =====================================================================
-- 11. Nuevo grupo de diciembre con prioridad para la lista de espera.
-- =====================================================================

-- Texto sobre el título, visibilidad en la lista y etapa de prioridad.
alter table public.eventos_privados add column if not exists etiqueta text not null default '';
alter table public.eventos_privados add column if not exists en_lista boolean not null default true;
alter table public.eventos_privados add column if not exists solo_lista_espera boolean not null default false;
alter table public.eventos_privados add column if not exists lista_de uuid references public.eventos_privados (id) on delete set null;
alter table public.eventos_privados add column if not exists aviso_publico_en timestamptz;
alter table public.eventos_privados add column if not exists aviso_solo_novedades boolean not null default true;

-- Quién ya recibió cada aviso (lista de espera / nuevo grupo): nadie lo recibe dos veces.
create table if not exists public.avisos_enviados (
  evento_id   uuid not null references public.eventos_privados (id) on delete cascade,
  tipo        text not null check (tipo in ('lista_espera', 'nuevo_grupo')),
  correo      text not null,
  enviado_en  timestamptz not null default now(),
  primary key (evento_id, tipo, correo)
);
alter table public.avisos_enviados enable row level security;
drop policy if exists avisos_admin on public.avisos_enviados;
create policy avisos_admin on public.avisos_enviados for select to authenticated using (public.es_admin());
revoke all on public.avisos_enviados from anon;
grant select on public.avisos_enviados to authenticated;
grant all on public.avisos_enviados to service_role;

-- El grupo de diciembre: mismo taller, mismo valor (US$99), 100 cupos.
-- Sábado 19 y domingo 20 de diciembre de 2026, 2:00 p. m. Nueva York / Colombia (EST = UTC-5).
-- Copia la descripción, las preguntas frecuentes y el aviso de riesgo del grupo de noviembre.
insert into public.eventos_privados (slug, titulo, etiqueta, subtitulo, detalles, resumen, contenido, acceso, aviso,
  fecha_tipo, fecha, fecha_fin, hora_inicio, horario, precio_centavos, cupos, inscripcion_abierta, visible,
  en_lista, solo_lista_espera, lista_de, enlace_pago, recordatorios)
select
  'call-o-put-diciembre',
  n.titulo,
  'NUEVO GRUPO · DICIEMBRE',
  'Taller práctico de opciones de nivel intermedio. Dos clases en vivo con Diana Gamboa para aprender a comparar contratos y escoger el que mejor encaja con tu lectura de la gráfica, el tiempo que esperas estar en la operación y el riesgo que estás dispuesto a asumir.',
  'USD 99 por las dos clases · 100 cupos · Incluye las grabaciones de las dos clases',
  'Nuevo grupo del taller completo: dos clases en vivo con Diana, el sábado 19 y el domingo 20 de diciembre. Incluye las grabaciones.',
  replace(replace(replace(n.contenido,
    '## Día 1 · Evaluar el contrato antes de entrar',
    E'## Sábado 19 · Qué reviso antes de comprar un contrato\n\nStrike, vencimiento, spread, liquidez y cómo responde el contrato al movimiento del activo, al paso del tiempo y a la volatilidad.'),
    '## Día 2 · Aplicar los criterios según tu operación',
    E'## Domingo 20 · De la gráfica a la cadena de opciones\n\nEjercicios para comparar contratos en casos de scalping, intradía y swing.'),
    '- Grabación de las dos clases.',
    '- Las grabaciones de las dos clases en tu portal.'),
  n.acceso,
  n.aviso,
  'exacta', '2026-12-19', '2026-12-20', '2026-12-19 14:00:00-05',
  '2:00 p. m. en Colombia y Nueva York · 11:00 a. m. en el Pacífico, ambos días · Duración por confirmar',
  9900, 100, true, true,
  false, true, n.id, 'https://buy.stripe.com/eVqaEXc9D8fA83TenIejK00', true
from public.eventos_privados n
where n.slug = 'call-o-put'
on conflict (slug) do nothing;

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
