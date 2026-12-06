-- ═══════════════════════════════════════════════════════════════════════════
-- STRATEC · PROPUESTA 15 · Biblioteca del Diagnóstico Integral de Seguridad
--
--   ███  NO EJECUTADO  ███  Probarlo primero en el proyecto de PRUEBA  ███
--   (stratec-pruebas). En producción lo pega el titular.
--
-- Va DESPUÉS de 02, 09 y 10 (aplicados en producción el 23-nov-2026).
-- El 13 y el 14 son opcionales: este script no depende de ellos.
--
-- Qué hace y por qué:
--   PASO 1  Agrega columnas opcionales (todas aceptan vacío) que el Diagnóstico
--           Integral necesita y el 10 no trae: sede evaluada y perfil integral
--           del diagnóstico; módulo de origen, tipo de dato y ficha del
--           hallazgo; tipo de evidencia de la amenaza; evidencia, incertidumbre
--           e implicación del factor PESTEL; recurso, indicador y evidencia de
--           cierre de la acción. Más un trigger que revisa que la sede sea del
--           mismo objeto de estudio del diagnóstico.
--   PASO 2  Dos ajustes mínimos:
--           · El Administrador puede dar de alta un diagnóstico aunque no esté
--             asignado al proyecto (el 10 dice que "el admin ve y opera todo" y
--             mdesr_can_prepare ya lo deja editar, pero la política de alta no
--             lo dejaba crear). Es permisiva: se suma, no reemplaza.
--           · action_items.completed_at se llena al marcar "completada" (el
--             CHECK del 10 lo exige y nada lo llenaba), igual que el P-4 del 13.
--   PASO 3  Carga la biblioteca publicada: metodología M-DESR 1.0, escala 5×5
--           con bandas y reglas de escalamiento, referencias normativas,
--           11 instrumentos (tronco común, 4 módulos y 6 giros) con sus
--           preguntas, y el catálogo de amenazas AM-01…AM-21.
--           Sin esta biblioteca no se puede crear ningún diagnóstico: el 10
--           exige metodología y escala PUBLICADAS.
--
-- No toca D-16, access_rules, mdesr_can_read ni el flujo de aprobación.
-- Los candados, la auditoría y el content_hash del 10 ya cubren las columnas
-- nuevas, porque trabajan sobre la fila completa.
--
-- Es idempotente: se puede correr varias veces. No borra ni modifica datos.
-- Lo publicado no se toca: si una versión ya existe publicada, se usa tal cual
-- (aviso "notice") y no se le agregan preguntas ni niveles.
-- Va en UNA sola consulta del SQL Editor (todo o nada).
-- Reversión: al final del archivo, comentada.
-- ═══════════════════════════════════════════════════════════════════════════


-- ═══ PASO 0 · Requisitos (se detiene sin cambiar nada si falta algo) ═══════
do $$
declare
  falta text[] := '{}';
  o text;
begin
  foreach o in array array[
    'public.methodology_versions', 'public.risk_scales', 'public.risk_scale_versions', 'public.risk_scale_levels',
    'public.risk_level_bands', 'public.escalation_rules', 'public.instruments', 'public.instrument_versions',
    'public.instrument_sections', 'public.questions', 'public.threat_catalog', 'public.normative_references',
    'public.assessments', 'public.findings', 'public.threats', 'public.pestel_factors', 'public.action_items',
    'public.sites'] loop
    if to_regclass(o) is null then falta := falta || o; end if;
  end loop;
  foreach o in array array['public.has_role(uuid, public.app_role)', 'public.mdesr_has_faculty(text, uuid)'] loop
    if to_regprocedure(o) is null then falta := falta || o; end if;
  end loop;
  if cardinality(falta) > 0 then
    raise exception 'Faltan objetos de los scripts 02, 09 o 10: %. No se cambió nada.', array_to_string(falta, ', ');
  end if;
end $$;


-- ═══ PASO 1 · Columnas aditivas (todas opcionales) ═════════════════════════

-- Diagnóstico: sede evaluada y perfil integral (giro, módulos, ficha técnica,
-- método, perfil del inmueble y datos de la encuesta de percepción).
-- Nota: si se borra una sede ligada a un diagnóstico que ya no está en
-- borrador, el candado del 10 impide quitarle la sede y el borrado se rechaza.
alter table public.assessments add column if not exists site_id uuid references public.sites(id) on delete set null;
alter table public.assessments add column if not exists integral_profile jsonb;
alter table public.assessments drop constraint if exists assessments_integral_profile_objeto;
alter table public.assessments add constraint assessments_integral_profile_objeto
  check (integral_profile is null or jsonb_typeof(integral_profile) = 'object');

-- Hallazgo: módulo de origen, tipo de dato y campos de la ficha sin columna propia.
alter table public.findings add column if not exists source_module text;
alter table public.findings add column if not exists data_kind text;
alter table public.findings add column if not exists ficha jsonb;
alter table public.findings drop constraint if exists findings_source_module_check15;
alter table public.findings add constraint findings_source_module_check15
  check (source_module is null or source_module in
         ('tronco','vulnerabilidades_controles','prevencion_perdidas','percepcion_cultura','proteccion_civil'));
alter table public.findings drop constraint if exists findings_data_kind_check15;
alter table public.findings add constraint findings_data_kind_check15
  check (data_kind is null or data_kind in ('dato','percepcion','hipotesis','dato_faltante'));
alter table public.findings drop constraint if exists findings_ficha_objeto;
alter table public.findings add constraint findings_ficha_objeto
  check (ficha is null or jsonb_typeof(ficha) = 'object');

-- Amenaza: separar incidente registrado, testimonio, percepción e hipótesis.
alter table public.threats add column if not exists evidence_kind text;
alter table public.threats drop constraint if exists threats_evidence_kind_check15;
alter table public.threats add constraint threats_evidence_kind_check15
  check (evidence_kind is null or evidence_kind in ('incidente_registrado','testimonio','percepcion','hipotesis'));

-- Factor PESTEL: evidencia o fuente en texto, incertidumbre e implicación.
alter table public.pestel_factors add column if not exists evidence_note text;
alter table public.pestel_factors add column if not exists uncertainty text;
alter table public.pestel_factors add column if not exists implication text;
alter table public.pestel_factors drop constraint if exists pestel_factors_uncertainty_check15;
alter table public.pestel_factors add constraint pestel_factors_uncertainty_check15
  check (uncertainty is null or uncertainty in ('baja','media','alta'));

-- Acción del plan de mejora: recurso, indicador en texto y evidencia de cierre esperada.
alter table public.action_items add column if not exists resource text;
alter table public.action_items add column if not exists indicator_note text;
alter table public.action_items add column if not exists closure_evidence text;

comment on column public.assessments.site_id is 'Sede evaluada (sites del objeto de estudio del diagnóstico).';
comment on column public.assessments.integral_profile is 'Perfil del Diagnóstico Integral: giro, módulos, ficha técnica, método, perfil del inmueble y datos de la encuesta de percepción.';
comment on column public.findings.ficha is 'Campos de la ficha del hallazgo sin columna propia: evidencia, controles, amenaza, dimensión PESTEL, brecha, módulos relacionados.';

-- La sede debe ser del mismo objeto de estudio del diagnóstico.
create or replace function public.mdesr_check_assessment_site()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.site_id is not null and not exists (
       select 1 from public.sites where id = new.site_id and study_object_id = new.study_object_id) then
    raise exception 'La sede no pertenece al objeto de estudio del diagnóstico.';
  end if;
  return new;
end $$;
revoke execute on function public.mdesr_check_assessment_site() from public, anon, authenticated;

drop trigger if exists mdesr_check_assessment_site on public.assessments;
create trigger mdesr_check_assessment_site before insert or update of site_id on public.assessments
  for each row execute function public.mdesr_check_assessment_site();


-- ═══ PASO 2 · Ajustes mínimos de permisos y datos ══════════════════════════

-- 2.1 El Administrador da de alta diagnósticos aunque no esté asignado.
--     Se suma (permisiva) a "mdesr alta" del 10; no la reemplaza.
drop policy if exists "mdesr alta admin" on public.assessments;
create policy "mdesr alta admin" on public.assessments for insert to authenticated
  with check (public.has_role(auth.uid(), 'admin') and public.mdesr_has_faculty('mdesr.prepare'));

-- 2.2 Fecha de término automática de las acciones (como el P-4 del 13).
create or replace function public.mdesr_action_completed_at()
returns trigger language plpgsql set search_path = public
as $$
begin
  if new.status = 'completada' then
    new.completed_at := coalesce(new.completed_at, now());
    new.progress_pct := 100;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.mdesr_action_completed_at() from public, anon, authenticated;

drop trigger if exists mdesr_action_completed_at on public.action_items;
create trigger mdesr_action_completed_at before insert or update of status, completed_at, progress_pct on public.action_items
  for each row execute function public.mdesr_action_completed_at();


-- ═══ PASO 3 · Biblioteca publicada ═════════════════════════════════════════
-- El SQL Editor no tiene sesión (auth.uid() es nulo), así que mdesr_publish
-- fallaría por la facultad. Se usa el modo interno del 10 (mdesr.internal),
-- que deja insertar directamente como "publicada", y se apaga al final.
do $$
declare
  v_met uuid;
  v_escala uuid;
  v_ver_escala uuid;
  v_dis uuid;
  v_inst uuid;
  v_ver uuid;
  v_st text;
  v_n int;
  v_orden int;
  ins jsonb;
  sec jsonb;
  -- Opciones de las preguntas de escala (percepción y cultura).
  v_opc_escala jsonb := $o$[
    {"valor":"1","etiqueta":"Totalmente en desacuerdo"},
    {"valor":"2","etiqueta":"En desacuerdo"},
    {"valor":"3","etiqueta":"Ni de acuerdo ni en desacuerdo"},
    {"valor":"4","etiqueta":"De acuerdo"},
    {"valor":"5","etiqueta":"Totalmente de acuerdo"},
    {"valor":"ns","etiqueta":"No sé"},
    {"valor":"na","etiqueta":"No aplica"}]$o$;
  -- Instrumentos. DIS va primero: los demás cuelgan de él.
  --   secciones: [código, título, nivel metodológico, fase]
  --   preguntas: [sección, código, texto, ayuda, tipo, opciones, crítica]
  --              (tipo vacío = si_no_ns; ayuda vacía = la ayuda común del instrumento)
  lib jsonb := $j$[
  {"code":"DIS","name":"Diagnóstico Integral de Seguridad — tronco común",
   "desc":"Preguntas que se aplican en todo Diagnóstico Integral: contexto, entorno (CPTED), accesos, incidentes y emergencias básicas.",
   "secciones":[["DIS-CTX","Contexto y perfil del inmueble","contexto",1],
                ["DIS-AMB","Entorno inmediato (CPTED)","contexto",2],
                ["DIS-ACC","Accesos y control","diagnostico",3],
                ["DIS-INC","Incidentes y reporte","diagnostico",3],
                ["DIS-EMR","Emergencias básicas","diagnostico",3]],
   "preguntas":[
    ["DIS-CTX","DIS-01","Giro y actividades principales que se realizan en el inmueble.","","texto"],
    ["DIS-CTX","DIS-02","Horarios de operación, turnos y periodos de mayor afluencia.","","texto"],
    ["DIS-CTX","DIS-03","Aforo o población usuaria habitual (personas).","Anota de dónde sale el dato: registro del cliente, conteo u observación.","numero"],
    ["DIS-CTX","DIS-04","Áreas críticas (efectivo, mercancía, información, equipos, personas).","","texto"],
    ["DIS-AMB","DIS-05","Los accesos y el perímetro tienen iluminación suficiente de noche."],
    ["DIS-AMB","DIS-06","Desde el entorno inmediato se puede ver quién se acerca a los accesos.","CPTED: vigilancia natural."],
    ["DIS-AMB","DIS-07","Los límites del predio están claramente marcados.","CPTED: refuerzo territorial."],
    ["DIS-AMB","DIS-08","Fachadas, bardas y áreas comunes muestran mantenimiento.","CPTED: mantenimiento."],
    ["DIS-ACC","DIS-09","Se controla quién entra y sale (personal, visitantes y proveedores).","","",null,true],
    ["DIS-ACC","DIS-10","Los accesos que no se usan permanecen cerrados y supervisados."],
    ["DIS-ACC","DIS-11","Existe un procedimiento para abrir y cerrar el inmueble."],
    ["DIS-INC","DIS-12","Se lleva un registro de incidentes con fecha, lugar y descripción."],
    ["DIS-INC","DIS-13","Incidentes del periodo evaluado y su fuente.","Separa el incidente registrado, el testimonio y la percepción. No incluyas nombres.","texto"],
    ["DIS-INC","DIS-14","El personal sabe a quién avisar ante un incidente o una emergencia."],
    ["DIS-EMR","DIS-15","Hay extintores accesibles, señalizados y con mantenimiento vigente.","Referencia: NOM-002-STPS-2010.","",null,true],
    ["DIS-EMR","DIS-16","Las rutas de salida están señalizadas y libres de obstáculos.","","",null,true],
    ["DIS-EMR","DIS-17","Hay números de emergencia visibles y actualizados."]]},

  {"code":"DIS-VUL","name":"Módulo: Evaluación de vulnerabilidades y controles",
   "desc":"Controles físicos, tecnológicos y organizacionales observados en el inmueble.",
   "secciones":[["VUL-FIS","Controles físicos","diagnostico",3],
                ["VUL-TEC","Controles tecnológicos","diagnostico",3],
                ["VUL-ORG","Controles organizacionales y procedimentales","diagnostico",3]],
   "preguntas":[
    ["VUL-FIS","VUL-01","Cerraduras, chapas y candados de accesos y áreas críticas en buen estado."],
    ["VUL-FIS","VUL-02","Ventanas, domos y accesos secundarios con protección acorde al riesgo."],
    ["VUL-FIS","VUL-03","Estacionamiento y zonas de carga con iluminación y supervisión."],
    ["VUL-TEC","VUL-04","Hay cámaras que cubren accesos y áreas críticas.","Registra la cobertura observada. No publiques la ubicación de las cámaras en documentos de circulación amplia."],
    ["VUL-TEC","VUL-05","Las grabaciones se conservan y alguien sabe recuperarlas."],
    ["VUL-TEC","VUL-06","Las alarmas o sensores se prueban y tienen a quién avisar."],
    ["VUL-ORG","VUL-07","Hay procedimientos de seguridad escritos y el personal los conoce."],
    ["VUL-ORG","VUL-08","Se controlan llaves, tarjetas y claves de acceso: quién las tiene y cuándo se cambian."],
    ["VUL-ORG","VUL-09","El personal de seguridad, propio o contratado, tiene consignas escritas."],
    ["VUL-ORG","VUL-10","Controles existentes que se observaron funcionando, con su evidencia.","","texto"]]},

  {"code":"DIS-PP","name":"Módulo: Análisis de prevención de pérdidas",
   "desc":"Procesos de recepción, inventario, caja, accesos y registro de diferencias. Se revisan procesos con datos agregados.",
   "ayuda":"Se evalúan procesos con datos agregados. No se señala a personas.",
   "secciones":[["PP-REC","Recepción y almacenamiento","diagnostico",3],
                ["PP-INV","Traslados, conteos e inventarios","diagnostico",3],
                ["PP-CAJ","Devoluciones, cancelaciones, descuentos, efectivo y cierre","diagnostico",3],
                ["PP-ACC","Accesos de personal, proveedores y contratistas","diagnostico",3],
                ["PP-DIF","Registro e investigación de diferencias","diagnostico",3]],
   "preguntas":[
    ["PP-REC","PP-01","La mercancía se recibe contra un documento y se cuenta al recibirla."],
    ["PP-REC","PP-02","El almacén o la bodega tienen acceso restringido."],
    ["PP-INV","PP-03","Se hacen conteos o inventarios periódicos y se documentan."],
    ["PP-INV","PP-04","Los traslados entre áreas o sucursales registran salida y llegada."],
    ["PP-CAJ","PP-05","Devoluciones, cancelaciones y descuentos requieren autorización y quedan registrados."],
    ["PP-CAJ","PP-06","El efectivo tiene límites, retiros parciales y arqueos."],
    ["PP-CAJ","PP-07","El cierre del día lo hacen al menos dos personas o queda registrado."],
    ["PP-ACC","PP-08","Proveedores y contratistas entran registrados y acompañados a las áreas sensibles."],
    ["PP-DIF","PP-09","Las diferencias de inventario o de caja se registran y se analizan por proceso."],
    ["PP-DIF","PP-10","Datos agregados de diferencias disponibles (periodo y fuente), sin nombres.","","texto"]]},

  {"code":"DIS-PERC","name":"Módulo: Diagnóstico de percepción y cultura de seguridad",
   "desc":"Cuestionario voluntario y anónimo. Los resultados se reportan agrupados y no se publican grupos de menos de 5 respuestas.",
   "secciones":[["PER-ENT","Percepción del entorno","contexto",3],
                ["PER-CON","Conocimiento","contexto",3],
                ["PER-CONF","Confianza en la respuesta","contexto",3],
                ["PER-PRA","Prácticas y comunicación","contexto",3],
                ["PER-BAR","Barreras para reportar","contexto",3],
                ["PER-INC","Inclusión y accesibilidad","contexto",3],
                ["PER-CPR","Conductas preventivas","contexto",3]],
   "preguntas":[
    ["PER-ENT","PER-01","Me siento seguro al llegar y salir del inmueble en mi horario habitual.","","escala_1_5"],
    ["PER-ENT","PER-02","Hay horarios o áreas donde me cuesta más pedir ayuda.","Pregunta inversa: un valor alto indica mayor dificultad.","escala_1_5"],
    ["PER-CON","PER-03","Sé cómo reportar una condición que podría afectar la seguridad.","","escala_1_5"],
    ["PER-CON","PER-04","Las instrucciones para actuar ante una emergencia son claras.","","escala_1_5"],
    ["PER-CONF","PER-05","Si reporto un incidente, sé quién dará seguimiento.","","escala_1_5"],
    ["PER-CONF","PER-06","Cuando se reporta un problema de seguridad, se atiende en un tiempo razonable.","","escala_1_5"],
    ["PER-PRA","PER-07","Los procedimientos de seguridad son aplicables a las tareas que realizo.","","escala_1_5"],
    ["PER-PRA","PER-08","Recibo a tiempo los avisos y cambios de seguridad.","","escala_1_5"],
    ["PER-BAR","PER-09","Puedo señalar una condición insegura sin temor a recibir un trato injusto.","","escala_1_5"],
    ["PER-BAR","PER-10","Reportar un problema me toma poco tiempo y esfuerzo.","","escala_1_5"],
    ["PER-INC","PER-11","Las rutas, avisos y procedimientos toman en cuenta a personas con discapacidad, adultos mayores y visitantes.","","escala_1_5"],
    ["PER-INC","PER-12","Las medidas de seguridad tratan a todas las personas con respeto.","","escala_1_5"],
    ["PER-CPR","PER-13","Antes de dejar mi área cierro, guardo o reviso lo que me corresponde.","","escala_1_5"],
    ["PER-CPR","PER-14","Si veo a alguien sin identificación en un área restringida, sé qué hacer.","","escala_1_5"],
    ["PER-BAR","PER-15","¿Qué cambio concreto facilitaría reportar un problema?","","texto"]]},

  {"code":"DIS-PC","name":"Módulo: Evaluación de Protección Civil",
   "desc":"Registro de lo observado y de lo que queda por validar. No es una resolución de la autoridad ni sustituye los trámites de Protección Civil.",
   "ayuda":"Anota si se observó o si queda por validar. No sustituye los trámites ante la autoridad.",
   "secciones":[["PC-RIE","Riesgos internos y externos","diagnostico",3],
                ["PC-ORG","Organización","diagnostico",3],
                ["PC-EQU","Equipos","diagnostico",3],
                ["PC-RUT","Rutas y señalización","diagnostico",3],
                ["PC-CAP","Capacitación y simulacros","diagnostico",3],
                ["PC-PRO","Procedimientos","diagnostico",3]],
   "preguntas":[
    ["PC-RIE","PC-01","Clasificación del inmueble según la normativa de Protección Civil del Estado de Morelos","","opcion_unica",["Riesgo ordinario","Riesgo alto","Por validar con la autoridad"]],
    ["PC-RIE","PC-02","Riesgos internos y externos identificados (cocinas, gas, tanques, colindancias, cauces, taludes).","","texto"],
    ["PC-ORG","PC-03","Existe una Unidad Interna o brigadas con integrantes identificados."],
    ["PC-EQU","PC-04","Los extintores son del tipo adecuado al riesgo, están señalizados y tienen revisión vigente.","Referencia: NOM-002-STPS-2010. Anota si se observó o si queda por validar.","",null,true],
    ["PC-EQU","PC-05","Hay detección de humo o alarma operando donde se requiere.","Referencia: NOM-002-STPS-2010. Anota si se observó o si queda por validar."],
    ["PC-EQU","PC-06","Hay botiquín con contenido revisado."],
    ["PC-RUT","PC-07","Las rutas de evacuación y las salidas de emergencia están señalizadas y libres.","","",null,true],
    ["PC-RUT","PC-08","Hay un punto de reunión identificado."],
    ["PC-CAP","PC-09","El personal se ha capacitado en primeros auxilios, combate de incendios o evacuación."],
    ["PC-CAP","PC-10","Se han hecho simulacros y existe registro."],
    ["PC-PRO","PC-11","Hay procedimientos escritos para sismo, incendio y fuga de gas."]]},

  {"code":"DIS-G-COM","name":"Giro: pequeño negocio o retail",
   "desc":"Preguntas adicionales para comercios y tiendas.",
   "secciones":[["G-ESP","Preguntas del giro","diagnostico",3]],
   "preguntas":[
    ["G-ESP","G-COM-01","La caja y el mostrador se ven desde la entrada."],
    ["G-ESP","G-COM-02","La mercancía de mayor valor está protegida o resguardada."],
    ["G-ESP","G-COM-03","Hay una indicación clara de qué hacer ante un asalto (no resistirse, avisar después)."],
    ["G-ESP","G-COM-04","El personal sabe actuar ante una llamada de presunta extorsión (colgar, no dar datos, avisar)."]]},

  {"code":"DIS-G-REST","name":"Giro: restaurante u hotel",
   "desc":"Preguntas adicionales para restaurantes y hoteles.",
   "secciones":[["G-ESP","Preguntas del giro","diagnostico",3]],
   "preguntas":[
    ["G-ESP","G-REST-01","La campana de cocina y el equipo contra incendio por grasas tienen revisión vigente.","Referencia: NOM-002-STPS-2010."],
    ["G-ESP","G-REST-02","Las instalaciones de gas tienen revisión y no hay fugas evidentes."],
    ["G-ESP","G-REST-03","Se controla el acceso a habitaciones, bodegas y áreas de servicio."],
    ["G-ESP","G-REST-04","Hay un procedimiento para objetos olvidados y pertenencias de huéspedes o comensales."]]},

  {"code":"DIS-G-BOD","name":"Giro: bodega o almacén",
   "desc":"Preguntas adicionales para bodegas, almacenes y centros de distribución.",
   "secciones":[["G-ESP","Preguntas del giro","diagnostico",3]],
   "preguntas":[
    ["G-ESP","G-BOD-01","Andenes y zona de carga con control de acceso y registro de vehículos."],
    ["G-ESP","G-BOD-02","Las unidades se revisan al entrar y salir."],
    ["G-ESP","G-BOD-03","Los pasillos están libres y la altura de estiba es segura."],
    ["G-ESP","G-BOD-04","Se controlan las llaves de montacargas, cortinas y bodegas."]]},

  {"code":"DIS-G-PLAZA","name":"Giro: plaza comercial",
   "desc":"Preguntas adicionales para plazas y centros comerciales.",
   "secciones":[["G-ESP","Preguntas del giro","diagnostico",3]],
   "preguntas":[
    ["G-ESP","G-PLAZA-01","La administración y los locatarios se coordinan para emergencias."],
    ["G-ESP","G-PLAZA-02","El estacionamiento tiene vigilancia, iluminación y control de salida."],
    ["G-ESP","G-PLAZA-03","Los locales tienen un canal común para avisos de seguridad."],
    ["G-ESP","G-PLAZA-04","Hay un procedimiento para niños extraviados y personas que piden ayuda."]]},

  {"code":"DIS-G-OFI","name":"Giro: empresa u oficina",
   "desc":"Preguntas adicionales para empresas y oficinas.",
   "secciones":[["G-ESP","Preguntas del giro","diagnostico",3]],
   "preguntas":[
    ["G-ESP","G-OFI-01","Las visitas se registran y se acompañan."],
    ["G-ESP","G-OFI-02","La información sensible (documentos y equipos) se resguarda al final del día."],
    ["G-ESP","G-OFI-03","Hay un procedimiento para recibir paquetería."],
    ["G-ESP","G-OFI-04","Hay un plan para avisar al personal ante una emergencia."]]},

  {"code":"DIS-G-CRIT","name":"Giro: aeropuerto o instalación crítica",
   "desc":"Preguntas adicionales para aeropuertos e instalaciones críticas.",
   "secciones":[["G-ESP","Preguntas del giro","diagnostico",3]],
   "preguntas":[
    ["G-ESP","G-CRIT-01","Las zonas restringidas están delimitadas y su acceso se acredita."],
    ["G-ESP","G-CRIT-02","Existe un plan de seguridad documentado y vigente para la instalación."],
    ["G-ESP","G-CRIT-03","Se revisa a personas, equipaje o vehículos según el nivel de acceso."],
    ["G-ESP","G-CRIT-04","Hay coordinación documentada con autoridades y servicios de emergencia."]]}
  ]$j$;
begin
  perform set_config('mdesr.internal', 'on', true);

  -- ── Metodología ───────────────────────────────────────────────────────────
  insert into public.methodology_versions (label, title, document_ref, status, published_at, change_notes)
  values ('M-DESR 1.0', 'Metodología M-DESR', 'docs/m-desr/02-modelo-logico.md', 'publicada', now(), 'Carga inicial (propuesta 15)')
  on conflict (label) do nothing
  returning id into v_met;
  if v_met is null then
    select id, status into v_met, v_st from public.methodology_versions where label = 'M-DESR 1.0';
    if v_st <> 'publicada' then
      raise exception 'La metodología M-DESR 1.0 ya existe con estado "%". Revísala antes de correr este script. No se cambió nada.', v_st;
    end if;
    raise notice 'M-DESR 1.0 ya estaba publicada: se usa tal cual.';
  end if;

  -- ── Escala de riesgo 5×5 ──────────────────────────────────────────────────
  insert into public.risk_scales (code, name, description)
  values ('MDESR-5X5', 'Escala de riesgo 5×5 (probabilidad × impacto)',
          'Nivel de riesgo = probabilidad × impacto, cada uno de 1 a 5.')
  on conflict (code) do nothing
  returning id into v_escala;
  if v_escala is null then
    select id into v_escala from public.risk_scales where code = 'MDESR-5X5';
  end if;

  insert into public.risk_scale_versions (risk_scale_id, methodology_version_id, version_label, probability_levels,
                                          impact_levels, status, published_at, change_notes)
  values (v_escala, v_met, '1.0', 5, 5, 'publicada', now(), 'Carga inicial (propuesta 15)')
  on conflict (risk_scale_id, version_label) do nothing
  returning id into v_ver_escala;

  if v_ver_escala is null then
    select status into v_st from public.risk_scale_versions where risk_scale_id = v_escala and version_label = '1.0';
    if v_st <> 'publicada' then
      raise exception 'La escala MDESR-5X5 1.0 ya existe con estado "%". Revísala antes de correr este script. No se cambió nada.', v_st;
    end if;
    raise notice 'La escala MDESR-5X5 1.0 ya estaba publicada: no se le agregan niveles ni bandas.';
  else
    insert into public.risk_scale_levels (scale_version_id, axis, value, label, descriptor) values
      (v_ver_escala, 'probabilidad', 1, 'Rara', 'Solo en circunstancias excepcionales.'),
      (v_ver_escala, 'probabilidad', 2, 'Improbable', 'Podría ocurrir, pero no se espera.'),
      (v_ver_escala, 'probabilidad', 3, 'Posible', 'Podría ocurrir en algún momento.'),
      (v_ver_escala, 'probabilidad', 4, 'Probable', 'Es de esperarse que ocurra.'),
      (v_ver_escala, 'probabilidad', 5, 'Casi segura', 'Ocurre o se espera que ocurra con frecuencia.'),
      (v_ver_escala, 'impacto', 1, 'Insignificante', 'Sin lesiones; daño mínimo a bienes; la operación no se interrumpe.'),
      (v_ver_escala, 'impacto', 2, 'Menor', 'Lesiones que solo requieren primeros auxilios; daño reparable de inmediato; interrupción breve.'),
      (v_ver_escala, 'impacto', 3, 'Moderado', 'Lesiones que requieren atención médica; daño a bienes que exige reparación; interrupción parcial de la operación.'),
      (v_ver_escala, 'impacto', 4, 'Mayor', 'Lesiones graves; pérdida importante de bienes; suspensión prolongada de la operación.'),
      (v_ver_escala, 'impacto', 5, 'Catastrófico', 'Pérdida de vidas o lesiones permanentes; pérdida de bienes críticos; cese de la operación.');

    -- Mismas bandas que METODOLOGIA_ISO31000 y riskLevel() del panel.
    insert into public.risk_level_bands (scale_version_id, level_code, label, min_score, max_score, color_hex, required_response) values
      (v_ver_escala, 'bajo', 'Bajo', 1, 4, '#4C8C5C', 'Se acepta con seguimiento de rutina'),
      (v_ver_escala, 'medio', 'Medio', 5, 9, '#D6AA3A', 'Atender en el corto plazo con responsable asignado'),
      (v_ver_escala, 'alto', 'Alto', 10, 15, '#D6742C', 'Atención prioritaria, en plazo inmediato o corto'),
      (v_ver_escala, 'critico', 'Crítico', 16, 25, '#A8242E', 'Atención inmediata e informe a la dirección');

    -- PROPUESTA A REVISAR POR EL TITULAR: niveles mínimos de escalamiento.
    insert into public.escalation_rules (scale_version_id, criterion, minimum_level, description) values
      (v_ver_escala, 'vida_humana', 'alto',
       'Si el escenario puede afectar la vida o la integridad de las personas, el nivel final no baja de Alto.'),
      (v_ver_escala, 'evacuacion', 'alto',
       'Si el escenario puede requerir evacuar el inmueble, el nivel final no baja de Alto.'),
      (v_ver_escala, 'integridad_estructural', 'alto',
       'Si el escenario puede afectar la integridad estructural del inmueble, el nivel final no baja de Alto.'),
      (v_ver_escala, 'cumplimiento_legal', 'medio',
       'Si el escenario puede afectar el cumplimiento de una obligación legal, el nivel final no baja de Medio.');
  end if;

  -- ── Referencias normativas ────────────────────────────────────────────────
  insert into public.normative_references (code, title, issuer, edition_year, reference_type, jurisdiction) values
    ('ISO-31000-2018', 'Gestión del riesgo — Directrices', 'ISO', 2018, 'norma_internacional', 'internacional'),
    ('NOM-002-STPS-2010', 'Condiciones de seguridad — Prevención y protección contra incendios en los centros de trabajo',
     'STPS', 2010, 'norma_mexicana', 'federal'),
    ('CPTED', 'Prevención del delito mediante el diseño ambiental', null, null, 'buena_practica', 'internacional')
  on conflict (code) do nothing;

  -- ── Instrumentos, versiones 1.0, secciones y preguntas ────────────────────
  for ins in select value from jsonb_array_elements(lib) loop
    insert into public.instruments (code, name, kind, parent_instrument_id, description)
    values (ins ->> 'code', ins ->> 'name', 'maestro',
            case when ins ->> 'code' = 'DIS' then null else v_dis end, ins ->> 'desc')
    on conflict (code) do nothing
    returning id into v_inst;
    if v_inst is null then
      select id into v_inst from public.instruments where code = ins ->> 'code';
    end if;
    if ins ->> 'code' = 'DIS' then v_dis := v_inst; end if;

    insert into public.instrument_versions (instrument_id, methodology_version_id, version_label, status, published_at, change_notes)
    values (v_inst, v_met, '1.0', 'publicada', now(), 'Carga inicial (propuesta 15)')
    on conflict (instrument_id, version_label) do nothing
    returning id into v_ver;

    if v_ver is null then
      select status into v_st from public.instrument_versions where instrument_id = v_inst and version_label = '1.0';
      if v_st <> 'publicada' then
        raise exception 'El instrumento % versión 1.0 ya existe con estado "%". Revísalo antes de correr este script. No se cambió nada.',
          ins ->> 'code', v_st;
      end if;
      raise notice 'El instrumento % versión 1.0 ya estaba publicado: no se le agregan preguntas.', ins ->> 'code';
      continue;
    end if;

    v_orden := 0;
    for sec in select value from jsonb_array_elements(ins -> 'secciones') loop
      v_orden := v_orden + 10;
      insert into public.instrument_sections (instrument_version_id, code, title, methodology_level, phase, sort_order)
      values (v_ver, sec ->> 0, sec ->> 1, sec ->> 2, (sec ->> 3)::smallint, v_orden);
    end loop;

    insert into public.questions (instrument_version_id, section_id, code, text, help_text, answer_type, options,
                                  is_critical, requires_evidence, applies_by_area, sort_order)
    select v_ver, s.id, p.e ->> 1, p.e ->> 2,
           coalesce(nullif(p.e ->> 3, ''), ins ->> 'ayuda'),
           coalesce(nullif(p.e ->> 4, ''), 'si_no_ns'),
           case when coalesce(nullif(p.e ->> 4, ''), 'si_no_ns') = 'escala_1_5' then v_opc_escala
                when jsonb_typeof(p.e -> 5) = 'array' then p.e -> 5 end,
           coalesce((p.e ->> 6)::boolean, false), false, false, (p.orden * 10)::int
      from jsonb_array_elements(ins -> 'preguntas') with ordinality as p(e, orden)
      join public.instrument_sections s on s.instrument_version_id = v_ver and s.code = p.e ->> 0;
    get diagnostics v_n = row_count;
    if v_n <> jsonb_array_length(ins -> 'preguntas') then
      raise exception 'Instrumento %: % de % preguntas no encontraron su sección. No se cambió nada.',
        ins ->> 'code', jsonb_array_length(ins -> 'preguntas') - v_n, jsonb_array_length(ins -> 'preguntas');
    end if;

    -- Misma huella que calcula mdesr_publish.
    update public.instrument_versions
       set content_hash = (select md5(coalesce(string_agg(q.code || '|' || q.text || '|' || q.answer_type || '|' || q.weight::text, '§' order by q.code), ''))
                             from public.questions q where q.instrument_version_id = v_ver)
     where id = v_ver;
  end loop;

  -- ── Catálogo de amenazas ──────────────────────────────────────────────────
  -- sector_modules: módulos sectoriales y, con prefijo "giro:", los giros.
  insert into public.threat_catalog (code, name, phenomenon, description, sector_modules) values
    ('AM-01', 'Robo con violencia o asalto', 'delictivo',
     'Robo a personas o al establecimiento con uso o amenaza de violencia.',
     array['giro:comercio','giro:restaurante_hotel','giro:bodega_almacen','giro:plaza_comercial','giro:empresa_oficina','empresarial_institucional']),
    ('AM-02', 'Robo hormiga o faltantes de mercancía', 'delictivo',
     'Faltantes de mercancía o insumos que se detectan en conteos o inventarios.',
     array['giro:comercio','giro:restaurante_hotel','giro:bodega_almacen','giro:plaza_comercial','empresarial_institucional']),
    ('AM-03', 'Intrusión fuera del horario', 'delictivo',
     'Ingreso no autorizado al inmueble cuando no hay operación.',
     array['giro:comercio','giro:restaurante_hotel','giro:bodega_almacen','giro:plaza_comercial','giro:empresa_oficina','giro:instalacion_critica','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-04', 'Extorsión telefónica o presencial', 'delictivo',
     'Intento de obtener dinero o datos mediante amenazas o engaños, por teléfono o en persona.',
     array['giro:comercio','giro:restaurante_hotel','giro:plaza_comercial','giro:empresa_oficina','empresarial_institucional']),
    ('AM-05', 'Cancelaciones, devoluciones o descuentos indebidos', 'delictivo',
     'Movimientos de caja sin autorización o sin registro que generan pérdidas.',
     array['giro:comercio','giro:restaurante_hotel','giro:plaza_comercial','empresarial_institucional']),
    ('AM-06', 'Vandalismo o daño a instalaciones', 'delictivo',
     'Daño intencional a fachadas, equipos o áreas comunes.',
     array['giro:comercio','giro:restaurante_hotel','giro:bodega_almacen','giro:plaza_comercial','giro:empresa_oficina','giro:instalacion_critica','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-07', 'Robo de vehículos o autopartes en estacionamiento', 'delictivo',
     'Robo de vehículos, autopartes u objetos dentro de vehículos estacionados.',
     array['giro:plaza_comercial','giro:empresa_oficina','giro:restaurante_hotel','empresarial_institucional']),
    ('AM-08', 'Robo de mercancía en recepción o en tránsito', 'delictivo',
     'Pérdida de mercancía al recibirla, cargarla o trasladarla.',
     array['giro:bodega_almacen','giro:comercio','empresarial_institucional']),
    ('AM-09', 'Acceso no autorizado a zonas restringidas', 'delictivo',
     'Ingreso de personas sin autorización a áreas de acceso controlado.',
     array['giro:instalacion_critica','giro:empresa_oficina','giro:bodega_almacen','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-10', 'Conato de incendio en cocina', 'quimico_tecnologico',
     'Fuego incipiente en cocina por grasas, gas o equipos.',
     array['giro:restaurante_hotel','giro:plaza_comercial','empresarial_institucional']),
    ('AM-11', 'Incendio en almacén o áreas de servicio', 'quimico_tecnologico',
     'Incendio en bodegas, cuartos de máquinas o áreas de servicio.',
     array['giro:comercio','giro:restaurante_hotel','giro:bodega_almacen','giro:plaza_comercial','giro:empresa_oficina','giro:instalacion_critica','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-12', 'Fuga de gas', 'quimico_tecnologico',
     'Fuga en instalaciones o recipientes de gas.',
     array['giro:restaurante_hotel','giro:comercio','giro:plaza_comercial','empresarial_institucional']),
    ('AM-13', 'Sismo', 'geologico',
     'Movimiento sísmico que afecta a las personas, el inmueble o la operación.',
     array['giro:comercio','giro:restaurante_hotel','giro:bodega_almacen','giro:plaza_comercial','giro:empresa_oficina','giro:instalacion_critica','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-14', 'Lluvias intensas o inundación', 'hidrometeorologico',
     'Encharcamientos, inundaciones o daños por lluvias intensas.',
     array['giro:comercio','giro:restaurante_hotel','giro:bodega_almacen','giro:plaza_comercial','giro:empresa_oficina','giro:instalacion_critica','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-15', 'Riña o agresión dentro del inmueble', 'socio_organizativo',
     'Conflicto entre personas que escala a agresión física.',
     array['giro:restaurante_hotel','giro:plaza_comercial','giro:instalacion_critica','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-16', 'Aglomeración en evacuación', 'socio_organizativo',
     'Concentración de personas que dificulta una salida ordenada.',
     array['giro:plaza_comercial','giro:instalacion_critica','giro:restaurante_hotel','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-17', 'Objeto sospechoso o amenaza de bomba', 'socio_organizativo',
     'Hallazgo de un objeto sospechoso o aviso de amenaza que obliga a actuar.',
     array['giro:instalacion_critica','giro:plaza_comercial','giro:empresa_oficina','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-18', 'Emergencia médica', 'sanitario_ecologico',
     'Persona que requiere atención médica urgente dentro del inmueble.',
     array['giro:comercio','giro:restaurante_hotel','giro:bodega_almacen','giro:plaza_comercial','giro:empresa_oficina','giro:instalacion_critica','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-19', 'Intoxicación alimentaria', 'sanitario_ecologico',
     'Afectación a comensales o huéspedes por alimentos o bebidas.',
     array['giro:restaurante_hotel','empresarial_institucional']),
    ('AM-20', 'Falla de sistemas o ataque informático', 'informatico',
     'Interrupción o acceso indebido a sistemas, equipos o información.',
     array['giro:empresa_oficina','giro:instalacion_critica','giro:comercio','empresarial_institucional','instalaciones_estrategicas']),
    ('AM-21', 'Robo en habitaciones o de pertenencias', 'delictivo',
     'Pérdida de pertenencias de huéspedes, comensales o personal.',
     array['giro:restaurante_hotel','empresarial_institucional'])
  on conflict (code) do nothing;

  perform set_config('mdesr.internal', 'off', true);
end $$;


-- ═══ PASO 4 · Que PostgREST vea las columnas nuevas sin esperar ════════════
notify pgrst, 'reload schema';


-- ═══ PASO 5 · Comprobaciones (solo lectura). Todas deben decir ok = true ═══
select 'Las 12 columnas nuevas existen' as objeto,
       (select count(*) from information_schema.columns
         where table_schema = 'public'
           and (table_name, column_name) in (
             ('assessments','site_id'), ('assessments','integral_profile'),
             ('findings','source_module'), ('findings','data_kind'), ('findings','ficha'),
             ('threats','evidence_kind'),
             ('pestel_factors','evidence_note'), ('pestel_factors','uncertainty'), ('pestel_factors','implication'),
             ('action_items','resource'), ('action_items','indicator_note'), ('action_items','closure_evidence'))) = 12 as ok
union all
select 'Política "mdesr alta admin" en assessments',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'assessments'
               and policyname = 'mdesr alta admin' and cmd = 'INSERT')
union all
select 'Sigue la política "mdesr alta" del 10 en assessments',
       exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'assessments'
               and policyname = 'mdesr alta')
union all
select 'Trigger de la sede del diagnóstico',
       exists (select 1 from pg_trigger where tgname = 'mdesr_check_assessment_site'
               and tgrelid = 'public.assessments'::regclass and not tgisinternal)
union all
select 'Trigger de la fecha de término de las acciones',
       exists (select 1 from pg_trigger where tgname = 'mdesr_action_completed_at'
               and tgrelid = 'public.action_items'::regclass and not tgisinternal)
union all
select 'Metodología M-DESR 1.0 publicada',
       exists (select 1 from public.methodology_versions where label = 'M-DESR 1.0' and status = 'publicada')
union all
select 'Escala MDESR-5X5 1.0 publicada con 10 niveles y 4 reglas',
       exists (select 1 from public.risk_scale_versions v join public.risk_scales s on s.id = v.risk_scale_id
                where s.code = 'MDESR-5X5' and v.version_label = '1.0' and v.status = 'publicada'
                  and (select count(*) from public.risk_scale_levels l where l.scale_version_id = v.id) = 10
                  and (select count(*) from public.escalation_rules r where r.scale_version_id = v.id) = 4)
union all
select 'Cada puntaje de 1 a 25 cae en una sola banda',
       (select count(*) from generate_series(1, 25) g
         where (select count(*) from public.risk_level_bands b
                  join public.risk_scale_versions v on v.id = b.scale_version_id
                  join public.risk_scales s on s.id = v.risk_scale_id
                 where s.code = 'MDESR-5X5' and v.version_label = '1.0'
                   and g between b.min_score and b.max_score) <> 1) = 0
union all
select 'Los 11 instrumentos 1.0 están publicados y tienen preguntas',
       (select count(*) from public.instruments i
          join public.instrument_versions v on v.instrument_id = i.id
         where i.code in ('DIS','DIS-VUL','DIS-PP','DIS-PERC','DIS-PC','DIS-G-COM','DIS-G-REST','DIS-G-BOD',
                          'DIS-G-PLAZA','DIS-G-OFI','DIS-G-CRIT')
           and v.version_label = '1.0' and v.status = 'publicada'
           and exists (select 1 from public.questions q where q.instrument_version_id = v.id)) = 11
union all
select 'Catálogo de amenazas con al menos 21 activas',
       (select count(*) from public.threat_catalog where active) >= 21
union all
select 'anon no puede ejecutar mdesr_check_assessment_site',
       not has_function_privilege('anon', 'public.mdesr_check_assessment_site()', 'execute');


-- ═══ REVERSIÓN (no se ejecuta; copiar y correr solo si hiciera falta) ══════
-- 1. Triggers, política y columnas (se pierde lo capturado en ellas):
--   drop trigger if exists mdesr_check_assessment_site on public.assessments;
--   drop function if exists public.mdesr_check_assessment_site();
--   drop trigger if exists mdesr_action_completed_at on public.action_items;
--   drop function if exists public.mdesr_action_completed_at();
--   drop policy if exists "mdesr alta admin" on public.assessments;
--   alter table public.assessments drop constraint if exists assessments_integral_profile_objeto;
--   alter table public.findings drop constraint if exists findings_source_module_check15;
--   alter table public.findings drop constraint if exists findings_data_kind_check15;
--   alter table public.findings drop constraint if exists findings_ficha_objeto;
--   alter table public.threats drop constraint if exists threats_evidence_kind_check15;
--   alter table public.pestel_factors drop constraint if exists pestel_factors_uncertainty_check15;
--   alter table public.assessments drop column if exists site_id, drop column if exists integral_profile;
--   alter table public.findings drop column if exists source_module, drop column if exists data_kind, drop column if exists ficha;
--   alter table public.threats drop column if exists evidence_kind;
--   alter table public.pestel_factors drop column if exists evidence_note, drop column if exists uncertainty,
--                                     drop column if exists implication;
--   alter table public.action_items drop column if exists resource, drop column if exists indicator_note,
--                                   drop column if exists closure_evidence;
--
-- 2. Biblioteca: NO se borra si ya hay diagnósticos que la usan (las llaves
--    foráneas lo impiden). Se retira, en la misma consulta:
--   select set_config('mdesr.internal', 'on', true);
--   update public.methodology_versions set status = 'retirada' where label = 'M-DESR 1.0';
--   update public.risk_scale_versions set status = 'retirada'
--    where version_label = '1.0' and risk_scale_id = (select id from public.risk_scales where code = 'MDESR-5X5');
--   update public.instrument_versions set status = 'retirada'
--    where version_label = '1.0' and instrument_id in (select id from public.instruments where code like 'DIS%');
--   select set_config('mdesr.internal', 'off', true);
--    Solo en la base de pruebas, sin diagnósticos, se pueden borrar (con
--    mdesr.internal en 'on'): questions, instrument_sections, instrument_versions,
--    instruments 'DIS%', bandas, niveles, reglas, la versión de la escala,
--    risk_scales 'MDESR-5X5' y methodology_versions 'M-DESR 1.0'.
--
-- 3. Catálogo de amenazas, solo si ninguna amenaza de un diagnóstico lo usa:
--   delete from public.threat_catalog t where t.code like 'AM-%'
--    and not exists (select 1 from public.threats x where x.threat_catalog_id = t.id);
--
--   notify pgrst, 'reload schema';
