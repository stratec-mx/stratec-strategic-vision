-- ═══════════════════════════════════════════════════════════════════════════
-- STRATEC · PROPUESTA 16 · Fases: Administrador y Consultor las ven y editan
--
--   ███  NO EJECUTADO  ███  Probarlo primero en el proyecto de PRUEBA  ███
--
-- Va DESPUÉS de 10 y 13 (requiere el 13: se detiene si no está aplicado).
--
-- Pedido del titular: "Como administrador o consultor debería poder ver y
-- editar las fases, ver quién las tiene asignadas, incluso editar aunque no
-- esté asignado alguien al proyecto".
--
--   F-1  project_phases.assigned_to: responsable de cada fase (opcional).
--        Debe ser una persona con rol en user_roles.
--   F-2  mdesr_can_manage_phases(proyecto): Administrador, Consultor, o
--        miembro del proyecto como elaborador o consultor validador.
--   F-3  Lectura de gestión: el Administrador y el Consultor ven TODOS los
--        proyectos, sus fases y su equipo (políticas "mdesr leer gestion").
--        NO amplía mdesr_can_read(): hallazgos, evidencias, diagnósticos,
--        bitácora y demás contenido siguen solo para miembros y admin.
--        NO toca D-16: el Consultor sigue sin ver clientes que no son de sus
--        proyectos (el panel muestra "Cliente no visible").
--   F-4  Editar fases: política "mdesr editar gestion" con F-2. Se suma a
--        "mdesr editar" (10) y "mdesr editar admin" (13); no las reemplaza.
--   F-5  completed_at / completed_by se llenan en la base al pasar a
--        'completada' (con quien hizo el cambio) y se limpian al salir. El 10
--        no lo hacía (lo hacía el panel).
--   F-6  mdesr_project_people(): el Consultor, igual que el admin, recibe a
--        todas las personas con rol (para elegir responsable de fase). Los
--        demás, sin cambio respecto del 13.
--
-- Es idempotente: se puede correr varias veces. No borra datos; solo agrega
-- la columna assigned_to (vacía).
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
  foreach o in array array['public.has_role(uuid, public.app_role)', 'public.mdesr_can_read(uuid)',
                           'public.mdesr_functions(uuid, uuid)', 'public.mdesr_project_people()'] loop
    if to_regprocedure(o) is null then falta := falta || o; end if;
  end loop;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'project_phases'
                 and policyname = 'mdesr editar admin') then
    falta := falta || 'política "mdesr editar admin" (script 13)'::text;
  end if;
  if not exists (select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
                 where t.typname = 'app_role' and e.enumlabel = 'consultant') then
    falta := falta || 'rol consultant (script 09)'::text;
  end if;
  if cardinality(falta) > 0 then
    raise exception 'Faltan objetos de los scripts 02, 09, 10 o 13: %. Corre primero el 13. No se cambió nada.',
      array_to_string(falta, ', ');
  end if;
end $$;


-- ═══ PASO 1 · F-1 · Responsable de la fase ═════════════════════════════════
alter table public.project_phases
  add column if not exists assigned_to uuid references auth.users(id) on delete set null;
create index if not exists project_phases_assigned_idx on public.project_phases (assigned_to)
  where assigned_to is not null;


-- ═══ PASO 2 · F-2 · Quién gestiona las fases ═══════════════════════════════
create or replace function public.mdesr_can_manage_phases(_project uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select _project is not null and (
         public.has_role(auth.uid(), 'admin')
      or public.has_role(auth.uid(), 'consultant')
      or public.mdesr_functions(_project) && array['elaborador','consultor_validador'])
$$;
revoke execute on function public.mdesr_can_manage_phases(uuid) from public, anon;
grant execute on function public.mdesr_can_manage_phases(uuid) to authenticated;


-- ═══ PASO 3 · F-3 · Lectura de gestión (proyecto, fases y equipo) ══════════
-- Permisivas: se suman a "mdesr leer" del 10.
drop policy if exists "mdesr leer gestion" on public.projects;
create policy "mdesr leer gestion" on public.projects for select to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'consultant'));

drop policy if exists "mdesr leer gestion" on public.project_phases;
create policy "mdesr leer gestion" on public.project_phases for select to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'consultant'));

drop policy if exists "mdesr leer gestion" on public.project_members;
create policy "mdesr leer gestion" on public.project_members for select to authenticated
  using (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'consultant'));


-- ═══ PASO 4 · F-4 · Editar fases ═══════════════════════════════════════════
drop policy if exists "mdesr editar gestion" on public.project_phases;
create policy "mdesr editar gestion" on public.project_phases for update to authenticated
  using (public.mdesr_can_manage_phases(project_id))
  with check (public.mdesr_can_manage_phases(project_id));


-- ═══ PASO 5 · F-1 y F-5 · Validación del responsable y fecha de término ════
create or replace function public.mdesr_phase_before_write()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.assigned_to is not null
     and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
     and not exists (select 1 from public.user_roles where user_id = new.assigned_to) then
    raise exception 'El responsable de la fase debe ser una persona con rol en el panel.'
      using errcode = '23514';
  end if;

  -- Fuera de admin y Consultor, el responsable debe ser del proyecto
  -- (miembro activo o responsable del proyecto): así nadie expone el nombre
  -- de alguien ajeno vía mdesr_project_people().
  if new.assigned_to is not null
     and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to)
     and auth.uid() is not null
     and not (public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'consultant'))
     and not exists (select 1 from public.project_members pm
                      where pm.project_id = new.project_id and pm.user_id = new.assigned_to
                        and pm.removed_at is null)
     and not exists (select 1 from public.projects p
                      where p.id = new.project_id and p.owner_id = new.assigned_to) then
    raise exception 'El responsable de la fase debe estar asignado al proyecto.'
      using errcode = '23514';
  end if;

  if new.status = 'completada' then
    if tg_op = 'INSERT' or old.status is distinct from 'completada' then
      new.completed_at := now();
      new.completed_by := coalesce(auth.uid(), new.completed_by);
    else
      -- Sigue completada: se conserva quién y cuándo la completó.
      new.completed_at := old.completed_at;
      new.completed_by := old.completed_by;
    end if;
  else
    new.completed_at := null;
    new.completed_by := null;
  end if;
  return new;
end $$;
revoke execute on function public.mdesr_phase_before_write() from public, anon, authenticated;

drop trigger if exists mdesr_phase_before_write on public.project_phases;
create trigger mdesr_phase_before_write before insert or update on public.project_phases
  for each row execute function public.mdesr_phase_before_write();


-- ═══ PASO 6 · F-6 · Nombres del equipo ═════════════════════════════════════
-- Igual que el 13, salvo que el Consultor también recibe a todas las
-- personas con rol (solo nombre; ni correo ni teléfono).
create or replace function public.mdesr_project_people()
returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = public
as $$
  with visibles as (
    select ur.user_id from public.user_roles ur
     where public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'consultant')
    union
    select pm.user_id from public.project_members pm
     where pm.removed_at is null and public.mdesr_can_read(pm.project_id)
    union
    select p.owner_id from public.projects p
     where p.owner_id is not null and public.mdesr_can_read(p.id)
    union
    select ph.assigned_to from public.project_phases ph
     where ph.assigned_to is not null and public.mdesr_can_read(ph.project_id)
    union
    select ph.completed_by from public.project_phases ph
     where ph.completed_by is not null and public.mdesr_can_read(ph.project_id)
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


notify pgrst, 'reload schema';


-- ═══ PASO 7 · Comprobaciones (solo lectura). Todas deben decir ok = true ═══
select 'F-1 columna project_phases.assigned_to' as objeto,
       exists (select 1 from information_schema.columns where table_schema = 'public'
               and table_name = 'project_phases' and column_name = 'assigned_to') as ok
union all
select 'F-2 función mdesr_can_manage_phases',
       to_regprocedure('public.mdesr_can_manage_phases(uuid)') is not null
union all
select 'F-2 anon no puede ejecutarla',
       not has_function_privilege('anon', 'public.mdesr_can_manage_phases(uuid)', 'execute')
union all
select 'F-3 "mdesr leer gestion" en projects, project_phases y project_members',
       (select count(*) = 3 from pg_policies where schemaname = 'public'
         and tablename in ('projects', 'project_phases', 'project_members')
         and policyname = 'mdesr leer gestion' and cmd = 'SELECT')
union all
select 'F-3 mdesr_can_read sin cambios (miembro o admin)',
       pg_get_functiondef('public.mdesr_can_read(uuid)'::regprocedure) not like '%consultant%'
union all
select 'F-4 política "mdesr editar gestion" en project_phases',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'project_phases'
               and policyname = 'mdesr editar gestion' and cmd = 'UPDATE')
union all
select 'F-4 siguen "mdesr editar" (10) y "mdesr editar admin" (13)',
       (select count(*) = 2 from pg_policies where schemaname = 'public' and tablename = 'project_phases'
         and policyname in ('mdesr editar', 'mdesr editar admin'))
union all
select 'F-5 trigger de responsable y fecha de término',
       exists (select 1 from pg_trigger where tgname = 'mdesr_phase_before_write'
               and tgrelid = 'public.project_phases'::regclass and not tgisinternal)
union all
select 'F-6 función mdesr_project_people',
       to_regprocedure('public.mdesr_project_people()') is not null
union all
select 'F-6 anon no puede ejecutarla',
       not has_function_privilege('anon', 'public.mdesr_project_people()', 'execute')
union all
select 'RLS activa en projects, project_members y project_phases',
       (select bool_and(relrowsecurity) from pg_class
         where oid in ('public.projects'::regclass, 'public.project_members'::regclass, 'public.project_phases'::regclass));


-- ═══ REVERSIÓN (no se ejecuta; copiar y correr solo si hiciera falta) ══════
-- Devuelve lo que dejó el 13. Borrar la columna pierde los responsables de
-- fase ya capturados; si se quieren conservar, omitir esa línea.
--
--   drop trigger if exists mdesr_phase_before_write on public.project_phases;
--   drop function if exists public.mdesr_phase_before_write();
--   drop policy if exists "mdesr editar gestion" on public.project_phases;
--   drop policy if exists "mdesr leer gestion" on public.projects;
--   drop policy if exists "mdesr leer gestion" on public.project_phases;
--   drop policy if exists "mdesr leer gestion" on public.project_members;
--   drop function if exists public.mdesr_can_manage_phases(uuid);
--   create or replace function public.mdesr_project_people()
--   returns table (user_id uuid, full_name text)
--   language sql stable security definer set search_path = public
--   as $$
--     with visibles as (
--       select ur.user_id from public.user_roles ur where public.has_role(auth.uid(), 'admin')
--       union
--       select pm.user_id from public.project_members pm
--        where pm.removed_at is null and public.mdesr_can_read(pm.project_id)
--       union
--       select p.owner_id from public.projects p
--        where p.owner_id is not null and public.mdesr_can_read(p.id)
--       union
--       select auth.uid()
--     )
--     select v.user_id, coalesce(nullif(btrim(pr.full_name), ''), 'Usuario sin nombre')
--       from visibles v left join public.profiles pr on pr.id = v.user_id
--      where v.user_id is not null
--   $$;
--   drop index if exists public.project_phases_assigned_idx;
--   alter table public.project_phases drop column if exists assigned_to;
--   notify pgrst, 'reload schema';
