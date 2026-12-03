-- ═══════════════════════════════════════════════════════════════════════════
-- STRATEC · PROPUESTA 12 · Registro de conversaciones, señales y bloqueos
--
--   ███  NO EJECUTADO  ███  Probarlo primero en el proyecto de PRUEBA  ███
--   (stratec-pruebas, gsrfnlxrhigenlothsok). En producción lo pega el titular.
--
-- Va DESPUÉS de 02 (has_role, leads). Crea:
--   · chat_conversations  una fila por conversación (sitio o WhatsApp): fechas,
--                         IP, navegador, página de origen, si terminó en
--                         prospecto y las señales de riesgo.
--   · chat_messages       los mensajes de cada conversación.
--   · chat_blocks         IP, teléfonos y correos bloqueados. Cada fila guarda
--                         quién bloqueó y cuándo, y quién desbloqueó y cuándo.
--                         No se borran: son la bitácora de bloqueos.
--   · chat_audit_log      bitácora de bloqueos, desbloqueos, borrados y
--                         retención (la llenan triggers y funciones).
--   · Funciones para el asistente (solo service_role): chat_log_turn,
--     chat_log_whatsapp, chat_block_match, chat_activity.
--   · Funciones para el panel (solo admin): chat_block, chat_unblock,
--     chat_delete_conversations, chat_delete_range.
--   · chat_retention(): recorta IP y navegador a los 30 días y borra
--     conversaciones de más de 30 días (ajustado el 3-dic-2026; antes 180). Opcional: programarla (al final).
--
-- Acceso: solo el rol admin ve las conversaciones (contienen IP y datos de
-- contacto). Nadie las escribe desde el navegador: las guarda la función
-- chat-agent con la llave de servicio. Bloquear, desbloquear y borrar: solo
-- admin, por las funciones de arriba, que dejan registro.
--
-- Es idempotente: se puede correr varias veces. No toca tablas existentes
-- (solo lee leads y rate_limits; la retención borra filas viejas de
-- rate_limits, que solo se usan 24 h). Va en UNA sola consulta (todo o nada).
-- Reversión: al final del archivo, comentada.
-- ═══════════════════════════════════════════════════════════════════════════


-- ═══ PASO 0 · Requisitos (se detiene sin cambiar nada si falta algo) ═══════
do $$
begin
  if to_regprocedure('public.has_role(uuid, public.app_role)') is null then
    raise exception 'Falta public.has_role(uuid, app_role): ejecuta antes 02-tablas-y-permisos.sql.';
  end if;
  if to_regclass('public.leads') is null then
    raise exception 'Falta la tabla public.leads: ejecuta antes 02-tablas-y-permisos.sql.';
  end if;
end $$;


-- ═══ PASO 1 · Tablas ═══════════════════════════════════════════════════════
create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'web' check (channel in ('web', 'whatsapp')),
  -- web: id de la ventana del chat (o huella si el navegador no lo manda);
  -- whatsapp: número del cliente (solo dígitos)
  session_key text not null check (length(session_key) between 1 and 120),
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  message_count integer not null default 0,
  ip text,                 -- completa 30 días; luego se borra (chat_retention)
  ip_prefix text,          -- red /24 (IPv4) o /48 (IPv6): queda para estadística
  user_agent text,         -- se borra con la IP
  page_path text,          -- página donde empezó la conversación
  phone text,              -- WhatsApp, o el que dejó al registrarse
  email text,
  contact_name text,
  lead_id uuid references public.leads(id) on delete set null,
  is_lead boolean not null default false,
  summary text,            -- WhatsApp: resumen del reporte de Greky
  risk_flags text[] not null default '{}',
  risk_score integer not null default 0,
  blocked_hits integer not null default 0,
  unique (channel, session_key)
);

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (length(content) <= 8000),
  flags text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.chat_blocks (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('ip', 'phone', 'email')),
  value text not null check (length(value) between 3 and 255),
  reason text check (length(reason) <= 500),
  conversation_id uuid references public.chat_conversations(id) on delete set null,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  removed_by uuid references auth.users(id) on delete set null,
  removed_at timestamptz,
  removal_reason text check (length(removal_reason) <= 500)
);

create table if not exists public.chat_audit_log (
  id bigint generated always as identity primary key,
  action text not null,
  actor uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_conversations_last_idx on public.chat_conversations (last_message_at desc);
create index if not exists chat_conversations_ip_idx on public.chat_conversations (ip, started_at desc) where ip is not null;
create index if not exists chat_conversations_flags_idx on public.chat_conversations using gin (risk_flags);
create index if not exists chat_messages_conv_idx on public.chat_messages (conversation_id, created_at);
create unique index if not exists chat_blocks_active_key on public.chat_blocks (kind, value) where active;
create index if not exists chat_audit_log_created_idx on public.chat_audit_log (created_at desc);


-- ═══ PASO 2 · Permisos (RLS): solo admin lee; nadie escribe directo ═══════
alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_blocks enable row level security;
alter table public.chat_audit_log enable row level security;

do $$
declare t text; p record;
begin
  foreach t in array array['chat_conversations', 'chat_messages', 'chat_blocks', 'chat_audit_log'] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t);
    end loop;
    execute format(
      'create policy "chat admin lee" on public.%I for select to authenticated using (public.has_role(auth.uid(), ''admin''))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;


-- ═══ PASO 3 · Funciones auxiliares ════════════════════════════════════════
-- Igual que normalizarBloqueo() en supabase/functions/chat-agent/riesgo.ts
create or replace function public.chat_normalize_block(p_kind text, p_value text)
returns text language sql immutable set search_path = public
as $$
  select case p_kind
    when 'phone' then right(regexp_replace(coalesce(p_value, ''), '\D', '', 'g'), 10)
    else lower(btrim(coalesce(p_value, '')))
  end
$$;

-- Red /24 o /48 de una IP; null si no es una IP válida
create or replace function public.chat_ip_prefix(p_ip text)
returns text language plpgsql immutable set search_path = public
as $$
declare v inet;
begin
  if p_ip is null or p_ip = '' then return null; end if;
  v := p_ip::inet;
  return network(set_masklen(v, case family(v) when 4 then 24 else 48 end))::text;
exception when others then
  return null;
end $$;

-- Pesos de las señales: los mismos de PESO en riesgo.ts
create or replace function public.chat_risk_score(p_flags text[])
returns integer language sql immutable set search_path = public
as $$
  select coalesce(sum(case f
    when 'inyeccion' then 3 when 'credenciales' then 3 when 'codigo' then 3 when 'historial_alterado' then 3
    when 'sistemas' then 2 when 'clientes' then 2 when 'personal' then 2 when 'volumen' then 2
    when 'precios_internos' then 1 when 'bloqueado' then 1 else 0 end), 0)::integer
  from (select distinct unnest(coalesce(p_flags, '{}')) as f) s
$$;

create or replace function public.chat_merge_flags(a text[], b text[])
returns text[] language sql immutable set search_path = public
as $$ select coalesce(array(select distinct x from unnest(coalesce(a, '{}') || coalesce(b, '{}')) x where x <> '' order by 1), '{}') $$;


-- ═══ PASO 4 · Funciones del asistente (solo service_role) ═════════════════
-- Guarda un turno del chat del sitio: el mensaje del visitante y la respuesta.
create or replace function public.chat_log_turn(
  p_channel text, p_key text, p_ip text, p_user_agent text, p_page text,
  p_user text, p_reply text, p_flags text[],
  p_lead uuid default null, p_phone text default null, p_email text default null,
  p_name text default null, p_blocked boolean default false
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
  v_flags text[] := public.chat_merge_flags(p_flags, case when p_blocked then array['bloqueado'] else '{}' end);
  v_n integer := (case when coalesce(p_user, '') <> '' then 1 else 0 end) + (case when coalesce(p_reply, '') <> '' then 1 else 0 end);
begin
  insert into public.chat_conversations as c
    (channel, session_key, ip, ip_prefix, user_agent, page_path, risk_flags, risk_score,
     lead_id, is_lead, phone, email, contact_name, blocked_hits, message_count)
  values
    (p_channel, left(p_key, 120), left(p_ip, 64), public.chat_ip_prefix(p_ip), left(p_user_agent, 300), left(p_page, 200),
     v_flags, public.chat_risk_score(v_flags), p_lead, p_lead is not null,
     left(p_phone, 40), left(p_email, 255), left(p_name, 100), case when p_blocked then 1 else 0 end, v_n)
  on conflict (channel, session_key) do update set
    last_message_at = now(),
    ip = coalesce(excluded.ip, c.ip),
    ip_prefix = coalesce(excluded.ip_prefix, c.ip_prefix),
    user_agent = coalesce(c.user_agent, excluded.user_agent),
    page_path = coalesce(c.page_path, excluded.page_path),
    risk_flags = public.chat_merge_flags(c.risk_flags, excluded.risk_flags),
    risk_score = public.chat_risk_score(public.chat_merge_flags(c.risk_flags, excluded.risk_flags)),
    lead_id = coalesce(excluded.lead_id, c.lead_id),
    is_lead = c.is_lead or excluded.is_lead,
    phone = coalesce(excluded.phone, c.phone),
    email = coalesce(excluded.email, c.email),
    contact_name = coalesce(excluded.contact_name, c.contact_name),
    blocked_hits = c.blocked_hits + excluded.blocked_hits,
    message_count = c.message_count + excluded.message_count
  returning id into v_id;

  if coalesce(p_user, '') <> '' then
    insert into public.chat_messages (conversation_id, role, content, flags)
    values (v_id, 'user', left(p_user, 8000), v_flags);
  end if;
  if coalesce(p_reply, '') <> '' then
    insert into public.chat_messages (conversation_id, role, content) values (v_id, 'assistant', left(p_reply, 8000));
  end if;
  return v_id;
end $$;

-- Guarda una conversación de WhatsApp que manda Greky al quedar quieta.
-- p_messages: [{"role": "user"|"assistant", "content": "...", "at": "2026-12-03T10:00:00Z", "flags": [...]}]
-- Solo se agregan los mensajes posteriores al último guardado (se puede reenviar sin duplicar).
create or replace function public.chat_log_whatsapp(
  p_phone text, p_name text, p_summary text, p_messages jsonb, p_lead boolean default false
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_id uuid;
  v_last timestamptz;
  v_flags text[];
  v_new integer;
begin
  if length(v_phone) < 8 then raise exception 'Número inválido'; end if;
  if jsonb_typeof(p_messages) <> 'array' then raise exception 'p_messages debe ser un arreglo'; end if;

  insert into public.chat_conversations as c (channel, session_key, phone, contact_name, summary, is_lead)
  values ('whatsapp', v_phone, v_phone, nullif(left(p_name, 100), ''), nullif(left(p_summary, 2000), ''), coalesce(p_lead, false))
  on conflict (channel, session_key) do update set
    contact_name = coalesce(excluded.contact_name, c.contact_name),
    summary = coalesce(excluded.summary, c.summary),
    is_lead = c.is_lead or excluded.is_lead
  returning id, (select max(created_at) from public.chat_messages m where m.conversation_id = c.id) into v_id, v_last;

  with nuevos as (
    insert into public.chat_messages (conversation_id, role, content, flags, created_at)
    select v_id, e->>'role', left(e->>'content', 8000),
           coalesce(array(select jsonb_array_elements_text(coalesce(e->'flags', '[]'::jsonb))), '{}'),
           coalesce((e->>'at')::timestamptz, now())
    from jsonb_array_elements(p_messages) e
    where e->>'role' in ('user', 'assistant') and coalesce(e->>'content', '') <> ''
      and (v_last is null or coalesce((e->>'at')::timestamptz, now()) > v_last)
    returning flags
  )
  select count(*)::integer,
         public.chat_merge_flags('{}', coalesce((select array_agg(x) from nuevos n2, unnest(n2.flags) x), '{}'))
    into v_new, v_flags
  from nuevos;

  update public.chat_conversations c set
    message_count = c.message_count + coalesce(v_new, 0),
    started_at = least(c.started_at, coalesce((select min(created_at) from public.chat_messages where conversation_id = v_id), c.started_at)),
    last_message_at = greatest(c.last_message_at, coalesce((select max(created_at) from public.chat_messages where conversation_id = v_id), c.last_message_at)),
    risk_flags = public.chat_merge_flags(c.risk_flags, v_flags),
    risk_score = public.chat_risk_score(public.chat_merge_flags(c.risk_flags, v_flags))
  where c.id = v_id;
  return v_id;
end $$;

-- ¿Está bloqueado? Devuelve el tipo del bloqueo que coincide ('ip', 'phone', 'email') o null.
create or replace function public.chat_block_match(p_ip text, p_phones text[] default '{}', p_emails text[] default '{}')
returns text
language sql stable security definer set search_path = public
as $$
  select b.kind from public.chat_blocks b
  where b.active and (
       (b.kind = 'ip' and b.value = public.chat_normalize_block('ip', p_ip))
    or (b.kind = 'phone' and b.value in (select public.chat_normalize_block('phone', x) from unnest(coalesce(p_phones, '{}')) x))
    or (b.kind = 'email' and b.value in (select public.chat_normalize_block('email', x) from unnest(coalesce(p_emails, '{}')) x)))
  limit 1
$$;

-- Actividad de una IP: mensajes en la última hora y conversaciones en 24 h (señal de volumen).
create or replace function public.chat_activity(p_ip text, p_key text)
returns table (mensajes_hora integer, conversaciones_dia integer, respuestas text[])
language sql stable security definer set search_path = public
as $$
  select
    (select count(*) from public.rate_limits r
      where r.ip = p_ip and r.action = 'chat_message' and r.created_at > now() - interval '1 hour')::integer,
    (select count(*) from public.chat_conversations c
      where c.ip = p_ip and c.started_at > now() - interval '24 hours')::integer,
    -- null = conversación nueva; arreglo = respuestas ya dadas en esa conversación
    (select coalesce(array_agg(m.content) filter (where m.content is not null), '{}')
       from public.chat_conversations c
       left join public.chat_messages m on m.conversation_id = c.id and m.role = 'assistant'
      where c.channel = 'web' and c.session_key = p_key
     having count(*) > 0)
$$;

revoke execute on function public.chat_log_turn(text, text, text, text, text, text, text, text[], uuid, text, text, text, boolean) from public, anon, authenticated;
revoke execute on function public.chat_log_whatsapp(text, text, text, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.chat_block_match(text, text[], text[]) from public, anon, authenticated;
revoke execute on function public.chat_activity(text, text) from public, anon, authenticated;
grant execute on function public.chat_log_turn(text, text, text, text, text, text, text, text[], uuid, text, text, text, boolean) to service_role;
grant execute on function public.chat_log_whatsapp(text, text, text, jsonb, boolean) to service_role;
grant execute on function public.chat_block_match(text, text[], text[]) to service_role;
grant execute on function public.chat_activity(text, text) to service_role;


-- ═══ PASO 5 · Funciones del panel (solo admin, con registro) ══════════════
create or replace function public.chat_require_admin()
returns void language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo un administrador puede hacer esto' using errcode = '42501';
  end if;
end $$;

create or replace function public.chat_block(p_kind text, p_value text, p_reason text default null, p_conversation uuid default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v text := public.chat_normalize_block(p_kind, p_value); v_id uuid;
begin
  perform public.chat_require_admin();
  if p_kind not in ('ip', 'phone', 'email') then raise exception 'Tipo de bloqueo inválido'; end if;
  if p_kind = 'phone' and length(v) <> 10 then raise exception 'El teléfono debe tener al menos 10 dígitos'; end if;
  if p_kind = 'email' and v !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Correo inválido'; end if;
  if p_kind = 'ip' then
    begin
      perform v::inet;
    exception when others then
      raise exception 'IP inválida';
    end;
  end if;
  select id into v_id from public.chat_blocks where kind = p_kind and value = v and active;
  if v_id is not null then return v_id; end if;
  insert into public.chat_blocks (kind, value, reason, conversation_id, created_by)
  values (p_kind, v, nullif(left(btrim(coalesce(p_reason, '')), 500), ''), p_conversation, auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.chat_unblock(p_id uuid, p_reason text default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform public.chat_require_admin();
  update public.chat_blocks
     set active = false, removed_by = auth.uid(), removed_at = now(),
         removal_reason = nullif(left(btrim(coalesce(p_reason, '')), 500), '')
   where id = p_id and active;
  if not found then raise exception 'Ese bloqueo no existe o ya estaba desactivado'; end if;
end $$;

create or replace function public.chat_delete_conversations(p_ids uuid[])
returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  perform public.chat_require_admin();
  delete from public.chat_conversations where id = any(coalesce(p_ids, '{}'));
  get diagnostics n = row_count;
  insert into public.chat_audit_log (action, actor, detail)
  values ('borrar_seleccion', auth.uid(), jsonb_build_object('borradas', n, 'pedidas', coalesce(array_length(p_ids, 1), 0)));
  return n;
end $$;

-- Borra las conversaciones cuyo último mensaje cae en [p_desde, p_hasta).
-- p_canal: 'web', 'whatsapp' o null (ambos). p_solo_sin_prospecto: no borra las que terminaron en prospecto.
create or replace function public.chat_delete_range(
  p_desde timestamptz, p_hasta timestamptz, p_canal text default null, p_solo_sin_prospecto boolean default true
) returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  perform public.chat_require_admin();
  if p_desde is null or p_hasta is null or p_hasta <= p_desde then raise exception 'Rango de fechas inválido'; end if;
  delete from public.chat_conversations
   where last_message_at >= p_desde and last_message_at < p_hasta
     and (p_canal is null or channel = p_canal)
     and (not coalesce(p_solo_sin_prospecto, true) or not is_lead);
  get diagnostics n = row_count;
  insert into public.chat_audit_log (action, actor, detail)
  values ('borrar_rango', auth.uid(), jsonb_build_object('borradas', n, 'desde', p_desde, 'hasta', p_hasta,
          'canal', p_canal, 'solo_sin_prospecto', p_solo_sin_prospecto));
  return n;
end $$;

revoke execute on function public.chat_require_admin() from public, anon;
revoke execute on function public.chat_block(text, text, text, uuid) from public, anon;
revoke execute on function public.chat_unblock(uuid, text) from public, anon;
revoke execute on function public.chat_delete_conversations(uuid[]) from public, anon;
revoke execute on function public.chat_delete_range(timestamptz, timestamptz, text, boolean) from public, anon;
grant execute on function public.chat_block(text, text, text, uuid) to authenticated;
grant execute on function public.chat_unblock(uuid, text) to authenticated;
grant execute on function public.chat_delete_conversations(uuid[]) to authenticated;
grant execute on function public.chat_delete_range(timestamptz, timestamptz, text, boolean) to authenticated;

-- Bitácora de bloqueos (además de las columnas de quién/cuándo en chat_blocks)
create or replace function public.chat_blocks_audit()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.chat_audit_log (action, actor, detail)
    values ('bloquear', new.created_by, jsonb_build_object('tipo', new.kind, 'valor', new.value, 'motivo', new.reason, 'bloqueo', new.id));
  elsif tg_op = 'UPDATE' and old.active and not new.active then
    insert into public.chat_audit_log (action, actor, detail)
    values ('desbloquear', new.removed_by, jsonb_build_object('tipo', new.kind, 'valor', new.value, 'motivo', new.removal_reason, 'bloqueo', new.id));
  end if;
  return new;
end $$;

drop trigger if exists chat_blocks_audit on public.chat_blocks;
create trigger chat_blocks_audit after insert or update on public.chat_blocks
  for each row execute function public.chat_blocks_audit();


-- ═══ PASO 6 · Retención ═══════════════════════════════════════════════════
-- Recorta IP y navegador de conversaciones de más de p_dias_ip días, borra
-- las de más de p_dias_conversacion días y limpia rate_limits de más de 7 días.
-- No se expone al panel: la corre pg_cron (abajo) o el titular en el SQL Editor.
create or replace function public.chat_retention(p_dias_ip integer default 30, p_dias_conversacion integer default 30)
returns table (ips_recortadas integer, conversaciones_borradas integer, rate_limits_borrados integer)
language plpgsql security definer set search_path = public
as $$
declare a integer; b integer; c integer := 0;
begin
  update public.chat_conversations set ip = null, user_agent = null
   where (ip is not null or user_agent is not null) and last_message_at < now() - make_interval(days => p_dias_ip);
  get diagnostics a = row_count;
  delete from public.chat_conversations where last_message_at < now() - make_interval(days => p_dias_conversacion);
  get diagnostics b = row_count;
  if to_regclass('public.rate_limits') is not null then
    delete from public.rate_limits where created_at < now() - interval '7 days';
    get diagnostics c = row_count;
  end if;
  insert into public.chat_audit_log (action, actor, detail)
  values ('retencion', auth.uid(), jsonb_build_object('ips_recortadas', a, 'conversaciones_borradas', b, 'rate_limits_borrados', c,
          'dias_ip', p_dias_ip, 'dias_conversacion', p_dias_conversacion));
  return query select a, b, c;
end $$;

revoke execute on function public.chat_retention(integer, integer) from public, anon, authenticated;


-- ═══ PASO 7 · Comprobación ═════════════════════════════════════════════════
select 'tablas con RLS' as revision,
       (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relrowsecurity
          and relname in ('chat_conversations', 'chat_messages', 'chat_blocks', 'chat_audit_log')) = 4 as ok
union all
select 'solo política de lectura (admin)',
       (select count(*) from pg_policies where schemaname = 'public'
          and tablename in ('chat_conversations', 'chat_messages', 'chat_blocks', 'chat_audit_log')) = 4
union all
select 'anon sin acceso a las tablas',
       not has_table_privilege('anon', 'public.chat_conversations', 'select')
union all
select 'el navegador no puede guardar turnos',
       not has_function_privilege('authenticated', 'public.chat_log_turn(text, text, text, text, text, text, text, text[], uuid, text, text, text, boolean)', 'execute')
union all
select 'normaliza teléfonos', public.chat_normalize_block('phone', '+52 (777) 123-4567') = '7771234567'
union all
select 'prefijo IPv4', public.chat_ip_prefix('189.203.10.77') = '189.203.10.0/24'
union all
select 'puntaje', public.chat_risk_score(array['inyeccion', 'clientes', 'inyeccion']) = 5;


-- ═══ OPCIONAL · Retención automática diaria con pg_cron ═══════════════════
-- Database → Extensions → activa pg_cron. Luego, en una consulta aparte:
--   select cron.schedule('chat-retencion', '15 9 * * *', $$select public.chat_retention(30, 30)$$);
-- (09:15 UTC = 03:15 en Cuernavaca). Para quitarla:
--   select cron.unschedule('chat-retencion');


-- ═══ REVERSIÓN (borra conversaciones, bloqueos y bitácora) ═════════════════
--   drop table if exists public.chat_messages, public.chat_blocks, public.chat_audit_log, public.chat_conversations cascade;
--   drop function if exists public.chat_log_turn(text, text, text, text, text, text, text, text[], uuid, text, text, text, boolean);
--   drop function if exists public.chat_log_whatsapp(text, text, text, jsonb, boolean);
--   drop function if exists public.chat_block_match(text, text[], text[]);
--   drop function if exists public.chat_activity(text, text);
--   drop function if exists public.chat_block(text, text, text, uuid);
--   drop function if exists public.chat_unblock(uuid, text);
--   drop function if exists public.chat_delete_conversations(uuid[]);
--   drop function if exists public.chat_delete_range(timestamptz, timestamptz, text, boolean);
--   drop function if exists public.chat_retention(integer, integer);
--   drop function if exists public.chat_blocks_audit();
--   drop function if exists public.chat_require_admin();
--   drop function if exists public.chat_merge_flags(text[], text[]);
--   drop function if exists public.chat_risk_score(text[]);
--   drop function if exists public.chat_ip_prefix(text);
--   drop function if exists public.chat_normalize_block(text, text);
