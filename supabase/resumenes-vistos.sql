-- =====================================================================
-- 13. Avisos de resumen nuevo: qué resumen (video y PDF de una clase ya dada) vio cada alumno.
-- El portal muestra un aviso flotante y un número en «Eventos» mientras haya un resumen sin ver;
-- al abrirlo (o al pulsar «Ahora no») se guarda aquí y deja de aparecer.
-- Si después se sube otro video o PDF a esa clase, el aviso vuelve a salir.
-- Ejecútalo en Supabase → SQL Editor. Se puede ejecutar varias veces: no borra datos.
-- =====================================================================
create table if not exists public.resumenes_vistos (
  usuario_id  uuid not null references auth.users (id) on delete cascade,
  evento_id   uuid not null references public.eventos_privados (id) on delete cascade,
  visto_en    timestamptz not null default now(),
  primary key (usuario_id, evento_id)
);
alter table public.resumenes_vistos enable row level security;

-- Cada alumno lee y marca solo lo suyo (la web lo hace desde el servidor).
drop policy if exists resumenes_vistos_propios on public.resumenes_vistos;
create policy resumenes_vistos_propios on public.resumenes_vistos for all to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
revoke all on public.resumenes_vistos from anon;
grant select, insert, update on public.resumenes_vistos to authenticated;
grant all on public.resumenes_vistos to service_role;
