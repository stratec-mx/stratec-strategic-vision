-- STRATEC · 12b: conversaciones en vivo en /app/conversaciones
-- Requiere 12-conversaciones.sql. Se puede correr más de una vez.
--
-- Agrega las tablas del chat a la publicación de Supabase Realtime para que el
-- panel muestre cada mensaje nuevo al instante, sin recargar. Sin este script el
-- panel igual se actualiza solo cada minuto.
--
-- Seguridad: Realtime respeta RLS. Solo quien pasa la política «chat admin lee»
-- (rol admin) recibe los avisos; los visitantes y el rol anon no reciben nada.

do $$
declare t text;
begin
  foreach t in array array['chat_conversations', 'chat_messages', 'chat_blocks'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Comprobación: deben salir las 3 tablas.
select tablename from pg_publication_tables
where pubname = 'supabase_realtime' and schemaname = 'public'
  and tablename in ('chat_conversations', 'chat_messages', 'chat_blocks')
order by tablename;
