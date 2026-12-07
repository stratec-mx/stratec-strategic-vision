-- ═══════════════════════════════════════════════════════════════════════════
-- STRATEC · PROPUESTA 16 · Proyectos: fases para Administrador y Consultor, y
--                          clientes que el Administrador asigna al Consultor
--
--   ███  NO EJECUTADO  ███  Probarlo primero en el proyecto de PRUEBA  ███
--
-- Va DESPUÉS de 10 y 13 (requiere el 13: se detiene si no está aplicado).
--
-- Pedidos del titular:
--   "Como administrador o consultor debería poder ver y editar las fases, ver
--   quién las tiene asignadas, incluso editar aunque no esté asignado alguien
--   al proyecto".
--   06-dic-2026 (regla final; reemplaza la decisión D-16 del 10, en la que el
--   Consultor solo veía clientes y documentos de los proyectos donde era
--   miembro): "En este momento hay un solo consultor pero como la intencion
--   es crecer la consultoria ponlo para que el admin asigne los clientes que
--   puede revisar el consultor. Mientras solo haya uno registrado puede
--   visualizar los clientes que existan".
--
--   REGLA C-1 · Qué revisa un Consultor (rol 'consultant', sin ser admin).
--   Lee un cliente y TODO el contenido M-DESR de los proyectos de ese cliente
--   (proyecto, fases, equipo, diagnósticos, hallazgos, amenazas,
--   vulnerabilidades, riesgo, tratamiento, seguimiento, bitácora, evidencias
--   —tabla y bucket mdesr-evidencias—, entregables con proyecto —tabla y
--   bucket mdesr-entregables—, comentarios de revisión, objetos de estudio,
--   planos y la vista mdesr_project_overview) cuando se cumple CUALQUIERA de:
--     a) es miembro del proyecto (como hasta ahora);
--     b) el Administrador le asignó el cliente: fila activa en
--        client_assignments (removed_at vacío) o clients.owner_id = él
--        (función mdesr_client_assigned del 10). Se asigna desde el panel,
--        Clientes → Personas asignadas (mdesr_assign_client, papel
--        "Consultor");
--     c) es el ÚNICO Consultor registrado (user_roles): entonces ve todos los
--        clientes, incluso los que aún no tienen proyecto, y todos los
--        proyectos. No hay que asignar nada mientras sea el único. Para
--        contar no se toman en cuenta las cuentas que además son admin (el
--        admin ya ve todo). En cuanto se registra un segundo Consultor, cada
--        uno ve solo a) y b): conviene asignarles sus clientes ANTES de darle
--        el rol al segundo.
--   Funciones: mdesr_consultor_ve_cliente(cliente) = b) o c);
--   mdesr_consultor_lee_cliente(cliente) = a), b) o c).
--
--   F-1  project_phases.assigned_to: responsable de cada fase (opcional).
--        Debe ser una persona con rol en user_roles.
--   F-2  mdesr_can_manage_phases(proyecto): Administrador; Consultor en los
--        proyectos que puede leer según C-1; o miembro del proyecto como
--        elaborador o consultor validador.
--   F-3  mdesr_can_read(proyecto) = miembro, Administrador, o Consultor si
--        mdesr_consultor_ve_cliente(cliente del proyecto). Todas las
--        políticas que la usan lo toman solas (tablas y storage). Las
--        políticas "mdesr leer gestion" de una versión anterior de este
--        script (que abrían al Consultor TODOS los proyectos) se quitan:
--        "mdesr leer" del 10 ya da lo mismo con la regla C-1 (el admin sigue
--        viendo todo).
--   F-4  Editar fases: política "mdesr editar gestion" con F-2. Se suma a
--        "mdesr editar" (10) y "mdesr editar admin" (13); no las reemplaza.
--   F-5  completed_at / completed_by se llenan en la base al pasar a
--        'completada' (con quien hizo el cambio) y se limpian al salir. El 10
--        no lo hacía (lo hacía el panel).
--   F-6  mdesr_project_people(): el Consultor, igual que el admin, recibe a
--        todas las personas con rol (solo el nombre, para elegir responsable
--        de fase). Los demás, sin cambio respecto del 13.
--   F-7  Entregables: la restrictiva "mdesr documentos consultor" (10) deja
--        ver al Consultor los documentos CON proyecto que puede leer según
--        C-1. Los documentos sin proyecto (módulo Documentos general) le
--        siguen cerrados, igual que antes.
--   F-8  Clientes (solo lectura): permisiva nueva "mdesr clientes consultor
--        asignados" (access_rules le sigue dando clients = false, así que sin
--        ella no lee ninguno directamente) y la restrictiva "mdesr clientes
--        consultor" (10) ajustada a C-1. Correo y teléfono (vista
--        client_contacts) NO cambian: siguen según el módulo Contactos de
--        access_rules (el Administrador decide si el Consultor los ve; la
--        restrictiva lo limita a estos mismos clientes). Prospectos,
--        oportunidades, cotizaciones, citas y actividades NO cambian: siguen
--        según access_rules. Si además tiene un rol limitado por D-26
--        (Asesor, etc.), "mdesr crm asignados" lo sigue limitando a sus
--        clientes asignados.
--
--   Escrituras: no se toca ninguna política de escritura, pero varias
--   combinan una facultad (mdesr_has_faculty) con mdesr_can_read(). Por eso
--   el Consultor con la facultad mdesr.prepare ahora también puede, en los
--   proyectos de sus clientes (C-1): subir y retirar evidencias, registrar
--   fuentes de información, capturar acciones, revisiones de seguimiento e
--   indicadores, editar el objeto de estudio (sitios, áreas, activos,
--   planos), escribir en la bitácora y comentar o atender comentarios de
--   revisión. Lo que sigue exigiendo ser miembro: el contenido del
--   diagnóstico (mdesr_can_prepare: elaborador, apoyo de campo o consultor
--   validador, diagnóstico en borrador y proyecto activo), los entregables
--   (elaborador), dar de alta diagnósticos y ligar objetos (elaborador o
--   consultor validador) y las transiciones de aprobación (función
--   asignada). Los candados del flujo (borrador, aprobado, cerrado) no
--   cambian.
--
--   ⚠ Si se vuelve a correr el 10 completo (o se vuelve a pegar su bloque E5
--   después de un 02), regresan mdesr_can_read() y las políticas de D-16
--   originales: correr de nuevo este 16 después.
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
                           'public.profiles', 'public.user_roles', 'public.clients', 'public.documents',
                           'public.access_rules', 'public.client_contacts', 'public.client_assignments'] loop
    if to_regclass(o) is null then falta := falta || o; end if;
  end loop;
  foreach o in array array['public.has_role(uuid, public.app_role)', 'public.mdesr_can_read(uuid)',
                           'public.mdesr_functions(uuid, uuid)', 'public.mdesr_project_people()',
                           'public.mdesr_is_member(uuid)', 'public.mdesr_crm_limited(uuid)',
                           'public.mdesr_client_assigned(uuid, uuid)', 'public.can_access(text, text)',
                           'public.mdesr_assign_client(uuid, uuid, text, text, boolean)'] loop
    if to_regprocedure(o) is null then falta := falta || o; end if;
  end loop;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'project_phases'
                 and policyname = 'mdesr editar admin') then
    falta := falta || 'política "mdesr editar admin" (script 13)'::text;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'documents'
                 and policyname = 'mdesr documentos consultor') then
    falta := falta || 'política "mdesr documentos consultor" (script 10, bloque E5)'::text;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'clients'
                 and policyname = 'mdesr clientes consultor') then
    falta := falta || 'política "mdesr clientes consultor" (script 10, bloque E5)'::text;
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


-- ═══ PASO 2 · C-1 · Qué clientes revisa el Consultor ═══════════════════════
-- b) cliente asignado por el admin, o c) es el único Consultor registrado
-- (sin contar cuentas que además son admin).
create or replace function public.mdesr_consultor_ve_cliente(_client uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select _client is not null
     and public.has_role(auth.uid(), 'consultant')
     and (public.mdesr_client_assigned(_client, auth.uid())
          or not exists (select 1 from public.user_roles ur
                          where ur.role::text = 'consultant'
                            and ur.user_id <> auth.uid()
                            and not public.has_role(ur.user_id, 'admin')))
$$;
revoke execute on function public.mdesr_consultor_ve_cliente(uuid) from public, anon;
grant execute on function public.mdesr_consultor_ve_cliente(uuid) to authenticated;

-- Lo anterior, o a) es miembro de algún proyecto del cliente.
create or replace function public.mdesr_consultor_lee_cliente(_client uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select _client is not null
     and public.has_role(auth.uid(), 'consultant')
     and (public.mdesr_consultor_ve_cliente(_client)
          or exists (select 1 from public.projects p
                      where p.client_id = _client and public.mdesr_is_member(p.id)))
$$;
revoke execute on function public.mdesr_consultor_lee_cliente(uuid) from public, anon;
grant execute on function public.mdesr_consultor_lee_cliente(uuid) to authenticated;


-- ═══ PASO 3 · F-3 · Lectura del proyecto y su contenido ════════════════════
-- Misma firma, security definer y stable: todas las políticas (tablas y
-- storage) que llaman a mdesr_can_read() lo toman sin recrearlas. Al
-- Consultor se le exige que el proyecto exista (el cliente sale de él), así
-- no puede subir archivos al bucket de evidencias bajo una carpeta inventada.
create or replace function public.mdesr_can_read(_project uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select _project is not null and (
         public.mdesr_is_member(_project)
      or public.has_role(auth.uid(), 'admin')
      or exists (select 1 from public.projects p
                  where p.id = _project and public.mdesr_consultor_ve_cliente(p.client_id)))
$$;
revoke execute on function public.mdesr_can_read(uuid) from public, anon;
grant execute on function public.mdesr_can_read(uuid) to authenticated;

-- "mdesr leer" (10) ya da esto con la regla C-1. Se quitan las de una versión
-- anterior de este script, que abrían al Consultor todos los proyectos.
drop policy if exists "mdesr leer gestion" on public.projects;
drop policy if exists "mdesr leer gestion" on public.project_phases;
drop policy if exists "mdesr leer gestion" on public.project_members;


-- ═══ PASO 4 · F-2 y F-4 · Quién gestiona las fases ═════════════════════════
create or replace function public.mdesr_can_manage_phases(_project uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select _project is not null and (
         public.has_role(auth.uid(), 'admin')
      or (public.has_role(auth.uid(), 'consultant') and public.mdesr_can_read(_project))
      or public.mdesr_functions(_project) && array['elaborador','consultor_validador'])
$$;
revoke execute on function public.mdesr_can_manage_phases(uuid) from public, anon;
grant execute on function public.mdesr_can_manage_phases(uuid) to authenticated;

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


-- ═══ PASO 7 · F-7 · Entregables del proyecto ═══════════════════════════════
-- Restrictiva (10): antes, Consultor solo con documentos de proyectos donde
-- fuera miembro. Ahora, los de proyectos que puede leer según C-1. Sigue sin
-- ver ni tocar documentos sin proyecto. Quién puede crear o editar
-- entregables lo siguen diciendo "mdesr entregables alta/editar" (elaborador
-- o admin).
drop policy if exists "mdesr documentos consultor" on public.documents;
create policy "mdesr documentos consultor" on public.documents as restrictive for all to authenticated
  using (not public.has_role(auth.uid(), 'consultant') or public.has_role(auth.uid(), 'admin')
         or (project_id is not null and public.mdesr_can_read(project_id)))
  with check (not public.has_role(auth.uid(), 'consultant') or public.has_role(auth.uid(), 'admin')
         or (project_id is not null and public.mdesr_can_read(project_id)));


-- ═══ PASO 8 · F-8 · Clientes que revisa el Consultor (solo lectura) ════════
drop policy if exists "mdesr clientes consultor" on public.clients;
create policy "mdesr clientes consultor" on public.clients as restrictive for select to authenticated
  using (not public.has_role(auth.uid(), 'consultant') or public.has_role(auth.uid(), 'admin')
         or public.mdesr_consultor_lee_cliente(id));

-- Permisiva: es la que de verdad le abre las filas (access_rules no le da el
-- módulo Clientes). Solo SELECT; insertar, editar y borrar siguen por
-- access_rules ("crm insert/update/delete" del 02). Quita también la de una
-- versión anterior de este script.
drop policy if exists "mdesr clientes de proyectos" on public.clients;
drop policy if exists "mdesr clientes consultor asignados" on public.clients;
create policy "mdesr clientes consultor asignados" on public.clients for select to authenticated
  using (public.mdesr_consultor_lee_cliente(id));

-- Correo y teléfono (vista client_contacts): no se tocan. Siguen como en el
-- 10, según el módulo Contactos de access_rules, que decide el Administrador.


notify pgrst, 'reload schema';


-- ═══ PASO 9 · Comprobaciones (solo lectura). Todas deben decir ok = true ═══
select 'F-1 columna project_phases.assigned_to' as objeto,
       exists (select 1 from information_schema.columns where table_schema = 'public'
               and table_name = 'project_phases' and column_name = 'assigned_to') as ok
union all
select 'C-1 funciones mdesr_consultor_ve_cliente y mdesr_consultor_lee_cliente',
       to_regprocedure('public.mdesr_consultor_ve_cliente(uuid)') is not null
       and to_regprocedure('public.mdesr_consultor_lee_cliente(uuid)') is not null
union all
select 'C-1 usan la asignación del admin (mdesr_client_assigned)',
       pg_get_functiondef('public.mdesr_consultor_ve_cliente(uuid)'::regprocedure) like '%mdesr_client_assigned%'
union all
select 'C-1 anon no puede ejecutarlas',
       not has_function_privilege('anon', 'public.mdesr_consultor_ve_cliente(uuid)', 'execute')
       and not has_function_privilege('anon', 'public.mdesr_consultor_lee_cliente(uuid)', 'execute')
union all
select 'C-1 el admin puede asignar con papel Consultor (client_assignments)',
       exists (select 1 from pg_constraint where conrelid = 'public.client_assignments'::regclass
               and contype = 'c' and pg_get_constraintdef(oid) like '%consultor%')
union all
select 'F-2 función mdesr_can_manage_phases con la regla C-1',
       coalesce(pg_get_functiondef(to_regprocedure('public.mdesr_can_manage_phases(uuid)')) like '%mdesr_can_read%', false)
union all
select 'F-2 anon no puede ejecutarla',
       not has_function_privilege('anon', 'public.mdesr_can_manage_phases(uuid)', 'execute')
union all
select 'F-3 mdesr_can_read usa la regla C-1',
       pg_get_functiondef('public.mdesr_can_read(uuid)'::regprocedure) like '%mdesr_consultor_ve_cliente%'
union all
select 'F-3 mdesr_can_read sigue siendo security definer',
       (select prosecdef from pg_proc where oid = 'public.mdesr_can_read(uuid)'::regprocedure)
union all
select 'F-3 anon no puede ejecutar mdesr_can_read',
       not has_function_privilege('anon', 'public.mdesr_can_read(uuid)', 'execute')
union all
select 'F-3 sin políticas "mdesr leer gestion" (abrían todos los proyectos)',
       not exists (select 1 from pg_policies where schemaname = 'public'
                   and policyname = 'mdesr leer gestion')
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
select 'F-7 "mdesr documentos consultor" usa la regla C-1',
       coalesce((select qual like '%mdesr_can_read%' and qual not like '%mdesr_is_member%'
                   from pg_policies where schemaname = 'public' and tablename = 'documents'
                    and policyname = 'mdesr documentos consultor'), false)
union all
select 'F-8 "mdesr clientes consultor" usa la regla C-1',
       coalesce((select qual like '%mdesr_consultor_lee_cliente%' from pg_policies where schemaname = 'public'
                   and tablename = 'clients' and policyname = 'mdesr clientes consultor'), false)
union all
select 'F-8 permisiva "mdesr clientes consultor asignados" solo de lectura',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'clients'
               and policyname = 'mdesr clientes consultor asignados' and cmd = 'SELECT' and permissive = 'PERMISSIVE')
       and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'clients'
                       and policyname = 'mdesr clientes de proyectos')
union all
select 'F-8 client_contacts sigue como en el 10 (según el módulo Contactos)',
       coalesce((select definition not like '%mdesr_consultor_lee_cliente%' and definition like '%contactos%'
                   from pg_views where schemaname = 'public' and viewname = 'client_contacts'), false)
union all
select 'F-8 el Consultor sigue sin prospectos, pipeline ni cotizaciones en access_rules',
       not exists (select 1 from public.access_rules where role::text = 'consultant'
                   and resource in ('leads', 'pipeline', 'quotes')
                   and (can_read or can_write))
union all
select 'RLS activa en projects, project_members, project_phases, clients y documents',
       (select bool_and(relrowsecurity) from pg_class
         where oid in ('public.projects'::regclass, 'public.project_members'::regclass, 'public.project_phases'::regclass,
                       'public.clients'::regclass, 'public.documents'::regclass));

-- Informativo (aparte, no es parte de la consulta): cuántos Consultores
-- cuentan para la regla c). Con 1, ese Consultor ve todos los clientes.
--   select count(distinct ur.user_id) from public.user_roles ur
--    where ur.role::text = 'consultant' and not public.has_role(ur.user_id, 'admin');


-- ═══ REVERSIÓN (no se ejecuta; copiar y correr solo si hiciera falta) ══════
-- Devuelve exactamente lo que dejaron el 10 y el 13 (vuelve D-16). Borrar la
-- columna pierde los responsables de fase ya capturados; si se quieren
-- conservar, omitir esa línea. Las asignaciones de clientes
-- (client_assignments) no se tocan: son del 10.
--
--   create or replace function public.mdesr_can_read(_project uuid)
--   returns boolean language sql stable security definer set search_path = public
--   as $$ select _project is not null and (public.mdesr_is_member(_project) or public.has_role(auth.uid(), 'admin')) $$;
--   drop policy if exists "mdesr documentos consultor" on public.documents;
--   create policy "mdesr documentos consultor" on public.documents as restrictive for all to authenticated
--     using (not public.has_role(auth.uid(), 'consultant') or public.has_role(auth.uid(), 'admin')
--            or (project_id is not null and public.mdesr_is_member(project_id)))
--     with check (not public.has_role(auth.uid(), 'consultant') or public.has_role(auth.uid(), 'admin')
--            or (project_id is not null and public.mdesr_is_member(project_id)));
--   drop policy if exists "mdesr clientes de proyectos" on public.clients;
--   drop policy if exists "mdesr clientes consultor asignados" on public.clients;
--   drop policy if exists "mdesr clientes consultor" on public.clients;
--   create policy "mdesr clientes consultor" on public.clients as restrictive for select to authenticated
--     using (not public.has_role(auth.uid(), 'consultant') or public.has_role(auth.uid(), 'admin')
--            or exists (select 1 from public.projects p where p.client_id = clients.id and public.mdesr_is_member(p.id)));
--   drop trigger if exists mdesr_phase_before_write on public.project_phases;
--   drop function if exists public.mdesr_phase_before_write();
--   drop policy if exists "mdesr editar gestion" on public.project_phases;
--   drop policy if exists "mdesr leer gestion" on public.projects;
--   drop policy if exists "mdesr leer gestion" on public.project_phases;
--   drop policy if exists "mdesr leer gestion" on public.project_members;
--   drop function if exists public.mdesr_can_manage_phases(uuid);
--   drop function if exists public.mdesr_consultor_lee_cliente(uuid);
--   drop function if exists public.mdesr_consultor_ve_cliente(uuid);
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
