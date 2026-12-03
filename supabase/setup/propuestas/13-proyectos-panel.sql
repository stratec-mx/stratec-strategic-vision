-- ═══════════════════════════════════════════════════════════════════════════
-- STRATEC · PROPUESTA 13 · Módulo Proyectos del panel (/app/proyectos)
--
--   ███  NO EJECUTADO  ███  Probarlo primero en el proyecto de PRUEBA  ███
--
-- Va DESPUÉS de 02, 09 y 10 (aplicados en producción el 23-nov-2026).
-- No depende del 11 y se puede correr antes o después de él.
--
-- Completa lo que el panel de Proyectos necesita y el 10 no trae
-- (detalle en docs/m-desr-inventario-modulos.md, sección 1):
--   P-1  mdesr_project_people(): nombres de las personas de los proyectos que
--        uno puede leer. profiles solo deja ver el perfil propio (salvo al
--        admin), así que un Consultor o un Analista no veía quién es el
--        responsable ni sus compañeros de equipo.
--   P-2  project_phases: el Administrador puede marcar el avance de las fases
--        aunque no sea miembro del proyecto (en el 10 solo podían el
--        elaborador y el consultor validador).
--   P-3  mdesr_next_project_code(): siguiente folio PRY-AAAA-NNN. Quien da de
--        alta solo ve sus proyectos y no puede calcularlo sin chocar.
--   P-4  projects.closed_at se llena al pasar a 'cerrado' o 'cancelado' y se
--        limpia si el proyecto se reabre.
--
-- No amplía la visibilidad: P-1 solo da nombres (no correo ni teléfono) de
-- personas con las que uno ya comparte un proyecto. No toca D-16 (el Consultor
-- sigue sin ver clientes que no son de sus proyectos).
--
-- Es idempotente: se puede correr varias veces. No borra ni modifica datos.
-- Va en UNA sola consulta del SQL Editor (todo o nada).
-- Reversión: al final del archivo, comentada.
-- ═══════════════════════════════════════════════════════════════════════════


-- ═══ PASO 0 · Requisitos (se detiene sin cambiar nada si falta algo) ═══════
do $$
declare
  falta text[] := '{}';
  o text;
begin
  foreach o in array array['public.projects', 'public.project_members', 'public.project_phases',
                           'public.profiles', 'public.user_roles'] loop
    if to_regclass(o) is null then falta := falta || o; end if;
  end loop;
  foreach o in array array['public.has_role(uuid, public.app_role)', 'public.mdesr_can_read(uuid)'] loop
    if to_regprocedure(o) is null then falta := falta || o; end if;
  end loop;
  if cardinality(falta) > 0 then
    raise exception 'Faltan objetos de los scripts 02 o 10: %. No se cambió nada.', array_to_string(falta, ', ');
  end if;
end $$;


-- ═══ PASO 1 · P-1 · Nombres del equipo ═════════════════════════════════════
-- Admin: todas las personas con rol. Los demás: responsables y miembros
-- activos de los proyectos que pueden leer, y ellos mismos.
create or replace function public.mdesr_project_people()
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = public
as $$
  with visibles as (
    select ur.user_id from public.user_roles ur
     where public.has_role(auth.uid(), 'admin')
    union
    select pm.user_id from public.project_members pm
     where pm.removed_at is null and public.mdesr_can_read(pm.project_id)
    union
    select p.owner_id from public.projects p
     where p.owner_id is not null and public.mdesr_can_read(p.id)
    union
    select auth.uid()
  )
  select v.user_id, coalesce(nullif(btrim(pr.full_name), ''), 'Usuario sin nombre')
    from visibles v
    left join public.profiles pr on pr.id = v.user_id
   where v.user_id is not null
$$;
revoke execute on function public.mdesr_project_people() from public, anon;
grant execute on function public.mdesr_project_people() to authenticated;


-- ═══ PASO 2 · P-2 · El Administrador marca fases ═══════════════════════════
-- Se suma (permisiva) a "mdesr editar" del 10; no la reemplaza.
drop policy if exists "mdesr editar admin" on public.project_phases;
create policy "mdesr editar admin" on public.project_phases for update to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));


-- ═══ PASO 3 · P-3 · Siguiente folio PRY-AAAA-NNN ═══════════════════════════
-- Solo quien puede dar de alta (admin o Consultor). Si dos personas piden el
-- folio a la vez, el índice único de projects.code rechaza el segundo alta y
-- el panel pide otro folio.
create or replace function public.mdesr_next_project_code()
returns text language plpgsql stable security definer set search_path = public
as $$
declare
  prefijo text := 'PRY-' || to_char(now() at time zone 'America/Mexico_City', 'YYYY') || '-';
  ultimo int;
begin
  if not (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'consultant')) then
    raise exception 'Solo el Administrador o un Consultor dan de alta proyectos.' using errcode = '42501';
  end if;
  select coalesce(max(substring(code from length(prefijo) + 1)::int), 0) into ultimo
    from public.projects
   where code like prefijo || '%' and substring(code from length(prefijo) + 1) ~ '^[0-9]+$';
  return prefijo || lpad((ultimo + 1)::text, 3, '0');
end $$;
revoke execute on function public.mdesr_next_project_code() from public, anon;
grant execute on function public.mdesr_next_project_code() to authenticated;


-- ═══ PASO 4 · P-4 · Fecha de cierre automática ═════════════════════════════
create or replace function public.mdesr_project_closed_at()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.status in ('cerrado', 'cancelado') then
    new.closed_at := coalesce(new.closed_at, now());
  else
    new.closed_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.mdesr_project_closed_at() from public, anon, authenticated;

drop trigger if exists mdesr_project_closed_at on public.projects;
create trigger mdesr_project_closed_at before insert or update of status, closed_at on public.projects
  for each row execute function public.mdesr_project_closed_at();


notify pgrst, 'reload schema';


-- ═══ PASO 5 · Comprobaciones (solo lectura). Todas deben decir ok = true ═══
select 'P-1 función mdesr_project_people' as objeto,
       to_regprocedure('public.mdesr_project_people()') is not null as ok
union all
select 'P-1 anon no puede ejecutarla',
       not has_function_privilege('anon', 'public.mdesr_project_people()', 'execute')
union all
select 'P-2 política "mdesr editar admin" en project_phases',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'project_phases'
               and policyname = 'mdesr editar admin' and cmd = 'UPDATE')
union all
select 'P-2 sigue la política "mdesr editar" del 10',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'project_phases'
               and policyname = 'mdesr editar')
union all
select 'P-3 función mdesr_next_project_code',
       to_regprocedure('public.mdesr_next_project_code()') is not null
union all
select 'P-3 anon no puede ejecutarla',
       not has_function_privilege('anon', 'public.mdesr_next_project_code()', 'execute')
union all
select 'P-4 trigger de fecha de cierre',
       exists (select 1 from pg_trigger where tgname = 'mdesr_project_closed_at'
               and tgrelid = 'public.projects'::regclass and not tgisinternal)
union all
select 'RLS activa en projects, project_members y project_phases',
       (select bool_and(relrowsecurity) from pg_class
         where oid in ('public.projects'::regclass, 'public.project_members'::regclass, 'public.project_phases'::regclass));


-- ═══ REVERSIÓN (no se ejecuta; copiar y correr solo si hiciera falta) ══════
-- Devuelve exactamente lo que dejó el script 10. No toca datos (closed_at ya
-- escrito se queda como está).
--
--   drop trigger if exists mdesr_project_closed_at on public.projects;
--   drop function if exists public.mdesr_project_closed_at();
--   drop function if exists public.mdesr_next_project_code();
--   drop policy if exists "mdesr editar admin" on public.project_phases;
--   drop function if exists public.mdesr_project_people();
--   notify pgrst, 'reload schema';
