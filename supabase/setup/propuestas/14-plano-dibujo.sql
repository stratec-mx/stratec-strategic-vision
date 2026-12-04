-- ═══════════════════════════════════════════════════════════════════════════
-- STRATEC · PROPUESTA 14 · Guardar en la base el plano de cada inmueble
--
--   ███  NO EJECUTADO  ███  Probarlo primero en el proyecto de PRUEBA  ███
--   (stratec-pruebas). En producción lo pega el titular.
--
-- Va DESPUÉS de 10 (sites, site_plans). Agrega UNA columna:
--   site_plans.drawing  jsonb  el dibujo completo del inmueble como lo arma el
--                              panel /app/inmuebles: predio, colindancias,
--                              elementos y cámaras, rutas, croquis interior por
--                              niveles y hallazgos. Las fotos NO van aquí.
--
-- Con esto el panel deja de guardar solo en el navegador: cada inmueble ligado
-- a un proyecto se sube como un sitio (sites) del objeto de estudio del
-- proyecto, con su plano (site_plans). Un proyecto puede tener varios
-- inmuebles. Quién lee y quién escribe lo deciden las políticas del 10
-- (mdesr_can_read_object / mdesr_can_edit_object); esta propuesta no las toca.
--
-- El perímetro, la superficie y el centro se siguen guardando también en sus
-- columnas (perimeter_geojson, measured_area_m2, center_lat/lng) para reportes.
-- Las tablas por elemento (plan_features, niveles del croquis) quedan para
-- cuando el modelo del plano se cierre; drawing es la fuente del panel.
--
-- Es idempotente: se puede correr varias veces. No borra ni modifica datos.
-- Reversión: al final del archivo, comentada.
-- ═══════════════════════════════════════════════════════════════════════════

do $$
begin
  if to_regclass('public.site_plans') is null then
    raise exception 'Falta public.site_plans (script 10). No se cambió nada.';
  end if;
end $$;

alter table public.site_plans add column if not exists drawing jsonb;

alter table public.site_plans drop constraint if exists site_plans_drawing_objeto;
alter table public.site_plans add constraint site_plans_drawing_objeto
  check (drawing is null or jsonb_typeof(drawing) = 'object');

comment on column public.site_plans.drawing is
  'Dibujo completo del inmueble del panel /app/inmuebles (predio, colindancias, elementos, rutas, croquis por niveles, hallazgos). Sin fotos.';

-- Que PostgREST vea la columna nueva sin esperar.
notify pgrst, 'reload schema';

-- ═══ Comprobación ══════════════════════════════════════════════════════════
-- select column_name, data_type from information_schema.columns
--  where table_schema = 'public' and table_name = 'site_plans' and column_name = 'drawing';

-- ═══ Reversión (borra los dibujos guardados) ═══════════════════════════════
-- alter table public.site_plans drop constraint if exists site_plans_drawing_objeto;
-- alter table public.site_plans drop column if exists drawing;
-- notify pgrst, 'reload schema';
