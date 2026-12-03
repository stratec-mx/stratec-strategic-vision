# M-DESR · Inventario de los módulos "En preparación" (3-dic-2026)

Qué hay ya en la base para cada módulo del menú marcado `enPreparacion` en
`src/components/app/panelNav.ts`, qué columnas cubren lo que describe la
pantalla y qué falta.

Fuentes revisadas:

- `supabase/setup/propuestas/10-m-desr-modelo.sql`: **aplicado en producción** el 23-nov-2026, junto con 02, 03, 07, 08 y 09.
- `supabase/setup/propuestas/11-correcciones-auditoria.sql`: **NO aplicado**.
- `docs/m-desr/02-modelo-logico.md` (Documento 02), secciones 3.2, 7 y 8.
- `src/integrations/supabase/types.ts`: **no tiene ninguna tabla de M-DESR**. Solo trae las de 02 y 09 (`user_capabilities`). Las páginas nuevas usan el cliente sin tipos (`supabase as unknown as SupabaseClient`), igual que Conversaciones.
- `src/lib/capabilities.ts` (facultades) y `src/lib/responsables.ts` (asignaciones de clientes).

Reglas comunes del script 10 que valen para los cuatro módulos:

- **Lectura.** `mdesr_can_read(project)` da acceso a los miembros activos del proyecto (`project_members`) y al Administrador. Nadie más ve proyectos, ni siquiera con facultades.
- **Escritura del contenido del diagnóstico.** `mdesr_can_prepare(assessment)` exige la facultad `mdesr.prepare`, la función `elaborador` o `consultor_validador` en el proyecto y que el diagnóstico esté en `borrador` o `devuelto`. El candado de estado lo pone `mdesr_guard_content`.
- **Facultades.** `has_capability()` del 09; en el panel, `useAuth().hasCapability()`. Las facultades no dan acceso a proyectos no asignados.
- **Matriz de módulos.** `access_rules` **no** tiene recursos de M-DESR: los módulos nuevos no se filtran con `can()`. Los filtra la RLS por proyecto.

---

## 1. Proyectos (`/app/proyectos`)

Pantalla: "seguimiento a cada servicio contratado: etapa, responsable, avance y fecha de entrega".

### Lo que existe (script 10)

| Objeto | Tipo | Uso en la pantalla |
|---|---|---|
| `projects` | tabla | `code`, `name`, `client_id`, `quote_id`, `deal_id`, `lead_id`, `sector_module`, `objective`, `scope`, `status` (`propuesta`, `activo`, `suspendido`, `cerrado`, `cancelado`), `current_phase` (1 a 8), `requires_independence`, `start_date`, `target_end_date`, `closed_at`, `owner_id`, `is_demo` |
| `project_phases` | tabla | 8 filas por proyecto. Las crea el trigger `mdesr_project_after_insert`. Lleva `status` (`pendiente`, `en_curso`, `completada`, `no_aplica`) y `notes`, obligatorias si el estado es `no_aplica` |
| `project_members` | tabla | Equipo: `elaborador`, `revisor`, `consultor_validador`, `apoyo_campo`, `observador`. Las bajas no se borran (`removed_at`) |
| `project_log_entries` | tabla | Bitácora del proyecto; solo admite agregar registros |
| `audit_log` | tabla | Auditoría automática |
| `mdesr_project_overview` | vista | Proyecto con `client_name`, para que el Consultor vea el nombre del cliente sin leer `clients` (D-16) |
| `mdesr_assign_member`, `mdesr_reassign_member`, `mdesr_unassign_member` | funciones | Asignar, reasignar y dar de baja. Exigen `admin.reassign_clients_projects` y un motivo de al menos 5 letras |
| `mdesr_functions`, `mdesr_is_member`, `mdesr_can_read` | funciones | Permisos |
| `mdesr_check_member` | trigger | La persona debe tener la facultad que pide su función |

**Políticas**

| Tabla | Operación | Quién puede |
|---|---|---|
| `projects` | leer | Miembros y admin |
| `projects` | alta | Admin o Consultor. Si lo crea un Consultor, el trigger lo pone como `consultor_validador` |
| `projects` | editar | Admin o el `consultor_validador` del proyecto |
| `project_members` | leer | Miembros y admin |
| `project_members` | alta | Quien tiene `admin.reassign_clients_projects`. El revisor también lo puede dar de alta el validador con `mdesr.assign_reviewer` |
| `project_phases` | editar | Solo `elaborador` o `consultor_validador` del proyecto |

### Cómo se cubre lo que pide la pantalla

| Dato de la pantalla | Columna |
|---|---|
| Etapa | `projects.current_phase` (catálogo C-01 de 8 fases) y `projects.status` |
| Cliente | `mdesr_project_overview.client_name`. Sirve también para el Consultor |
| Responsable | `projects.owner_id` (responsable administrativo) y el `consultor_validador` activo en `project_members` |
| Avance | No hay columna. Se calcula: fases `completada` o `no_aplica` entre 8 (`project_phases`) |
| Fecha de entrega | `projects.target_end_date` |

### Lo que falta en la base

Lo cubre el script nuevo `13-proyectos-panel.sql`, **no ejecutado**.

1. **Nombres del equipo.** `profiles` solo deja leer el perfil propio, salvo al admin (02). Un Consultor o un Analista vería "Usuario sin rol" en lugar del nombre del responsable o de sus compañeros. El script agrega la función `mdesr_project_people()`, que da el nombre de las personas de los proyectos que uno puede leer.
2. **El admin no puede marcar fases** si no es miembro del proyecto: la política de `project_phases` solo admite `elaborador` y `consultor_validador`. El comentario del 10 dice que "el admin ve y opera todo". El script agrega la política `mdesr editar admin`.
3. **Folio del proyecto.** `code` es obligatorio y único, pero no tiene secuencia. Un Consultor solo ve sus proyectos, así que no puede calcular el siguiente folio sin chocar. El script agrega `mdesr_next_project_code()` (`PRY-AAAA-NNN`, `security definer`). Sin el 13, el panel propone un folio con los proyectos que ve, y el usuario lo puede cambiar.
4. **`closed_at`.** Nada lo llena al pasar a `cerrado` o `cancelado`. El script agrega un trigger que lo pone y lo limpia si el proyecto se reabre.
5. **Sin código de base, pero anotado:**
   - **El Consultor no puede elegir cliente para un proyecto nuevo.** La política restrictiva `mdesr clientes consultor` (D-16) solo le deja ver los clientes de sus proyectos, y `access_rules` no le da lectura de `clients`. Por eso solo el admin puede dar de alta proyectos de clientes nuevos. El panel lo explica. Ampliarlo es decisión del titular: no se tocó D-16.
   - **Alta con `.select()`.** Si un Consultor da de alta con `.insert().select()`, PostgREST aplica la regla de lectura a la fila nueva antes de que el trigger lo agregue como miembro, y falla. El panel genera el `id` en el navegador e inserta sin `.select()`.
   - **11 (M-2) no está aplicado.** Hoy el `with check` de "mdesr dar de baja" permite cambiar el proyecto, la persona o la función de una asignación. El panel solo da de baja con las funciones `mdesr_*_member`, pero la base no lo impide hasta que se aplique el 11.

---

## 2. Inspecciones y diagnósticos (`/app/inspecciones`)

Pantalla: "visitas de inspección y diagnósticos de cada sede, con sus hallazgos y evidencias".

### Lo que existe (script 10)

**Tablas**

| Tabla | Para qué |
|---|---|
| `assessments` | `code`, `kind` (`diagnostico_inicial`, `rediagnostico`, `seguimiento`), `status` (9 estados, C-16), `revision_no`, `fieldwork_start`, `fieldwork_end`, `summary`, `overall_level`, `validation_basis`, `approval_basis`, `closed_at` |
| `assessment_instruments` | Instrumentos aplicados |
| `responses` | Respuestas |
| `information_sources` | Fuentes |
| `pestel_factors`, `pestel_factor_sources` | PESTEL |
| `findings` | Hallazgos: tipo, severidad, área, activo, pregunta, criterio, origen y `review_status` |
| `threats`, `threat_sources` | Amenazas |
| `vulnerabilities`, `vulnerability_findings` | Vulnerabilidades |
| `evidence`, `finding_evidence`, `response_evidence` | Evidencias, en el bucket privado `mdesr-evidencias` con ruta `{project_id}/{id}…` |
| `approval_records` | Historial de aprobación; solo admite agregar |
| `review_comments` | Comentarios de revisión |

**Funciones**

- `mdesr_transition(assessment, action, …)`: flujo de envío, revisión, validación, aprobación, rechazo y cierre, con autoría y la independencia R-04 y R-05.
- `mdesr_check_submission`.
- `mdesr_can_prepare`.
- `mdesr_guard_content`: candado por estado.
- `mdesr_guard_evidence`: una evidencia no se borra, se retira.
- `mdesr_audit`.

**Visitas.** No hay tabla "visita". La visita es `project_log_entries` con `entry_type = 'visita'` (puede ligar `appointment_id` y `assessment_id`). El periodo de campo va en `assessments.fieldwork_start` y `fieldwork_end`.

### Qué cubre la pantalla

- Diagnósticos por sede: `assessments.study_object_id`. La sede está en `sites`, que cuelga de `study_objects`. Un diagnóstico apunta al objeto de estudio, no a una sede concreta.
- Hallazgos: `findings`.
- Evidencias: `evidence` y `finding_evidence`.

### Lo que falta

- **Datos de biblioteca.** `assessments` exige `methodology_version_id` y `risk_scale_version_id`, y `mdesr_check_assessment` pide que estén publicados. El 10 no carga ninguna versión de metodología, ni escala, ni instrumentos (C-01, C-02 y C-11 son etiquetas, no filas de `methodology_versions` ni `risk_scale_*`). **Sin un script de carga inicial no se puede crear ni un diagnóstico.**
- **Inmuebles reales.** `study_objects`, `sites` y `areas` ya existen en la base, pero `/app/inmuebles` es un prototipo que guarda en el navegador (Documento 04). Para registrar un diagnóstico, antes hay que llevar Inmuebles a la base.
- **Comentarios.** Falta aplicar el 11 (M-3): hoy un comentario de revisión se puede reescribir.
- **Tipos.** No hay tipos generados (`types.ts`).

---

## 3. Análisis de riesgos (`/app/riesgos`)

Pantalla: "evaluará los riesgos de cada sede con M-DESR y los ordenará por nivel de atención".

### Lo que existe (script 10)

| Objeto | Tipo | Para qué |
|---|---|---|
| `risk_scenarios` | tabla | `code`, `title`, `threat_id`, `cause`, `consequence`, `area_id`, `priority_rank` |
| `risk_scenario_vulnerabilities`, `_assets`, `_findings`, `_controls` | tablas | Vínculos del escenario |
| `controls` | tabla | Controles |
| `control_effectiveness_reviews` | tabla | Eficacia de los controles; solo admite agregar |
| `risk_evaluations` | tabla | Inherente y residual: `probability`, `impact`, `score` calculado, `calculated_level`, criterios de escalamiento, `final_level`, `is_current`; solo admite agregar |
| `risk_evaluation_controls` | tabla | Controles considerados en la evaluación |
| `risk_scales`, `risk_scale_versions`, `risk_scale_levels`, `risk_level_bands`, `escalation_rules` | tablas | Escala de riesgo (biblioteca) |
| `mdesr_before_risk_evaluation` | trigger | Calcula la banda y el escalamiento, y versiona |
| `mdesr_level_rank` | función | Ordena los niveles de riesgo |

Ordenar "por nivel de atención": `risk_evaluations.final_level` (vigente, `is_current`), con `mdesr_level_rank()`, y `risk_scenarios.priority_rank` de la fase 6.

### Lo que falta

- **Escala de riesgo.** No hay ninguna escala publicada con sus bandas. Sin ella, el trigger no puede calcular el nivel. Va en el mismo script de carga inicial de la biblioteca.
- **Catálogo de amenazas.** `threat_catalog` está vacío (C-12). No es obligatorio, porque `threats.threat_catalog_id` es opcional.
- **Vista de la matriz.** No hay vista "matriz de riesgos": escenario con su evaluación inherente y residual vigentes. Se puede armar en el panel o con una vista nueva.
- Depende de que exista un diagnóstico (módulo 2).

---

## 4. Planes de tratamiento (`/app/tratamiento`)

Pantalla: "medidas para atender cada riesgo, con responsable, plazo y seguimiento".

### Lo que existe (script 10)

| Objeto | Para qué |
|---|---|
| `treatments` | Por escenario: `strategy`, `description`, `target_level`, `owner_party` |
| `recommendations` | `solution_line`, `priority`, `term`, `service_code` |
| `treatment_recommendations`, `recommendation_findings` | Vínculos |
| `action_items` | Responsable (`responsible_party`, `responsible_name`), plazo (`due_date`), `status`, `progress_pct` y `verification_note` |
| `action_item_evidence` | Evidencia de cada acción |
| `followup_reviews` | Seguimiento (fase 8) |
| `indicators`, `indicator_measurements` | Indicadores y sus mediciones |

**Políticas.**

- `action_items`, `followup_reviews` e `indicators`: escribe quien tiene `mdesr.prepare` y puede leer el proyecto.
- `treatments` y `recommendations`: entran en el candado de contenido del diagnóstico. Solo se editan en `borrador` o `devuelto`.

### Qué cubre la pantalla

| Dato de la pantalla | Columna |
|---|---|
| Responsable | `action_items.responsible_party` y `responsible_name`. Es texto libre: el responsable suele ser del cliente |
| Plazo | `action_items.due_date` |
| Seguimiento | `status`, `progress_pct` y `followup_reviews` |

### Lo que falta

- **Origen de las acciones.** `action_items.recommendation_id` es obligatorio. Las acciones solo nacen de recomendaciones de un diagnóstico, así que el módulo depende de los módulos 2 y 3.
- **`completed_at`.** Nada lo llena. El `CHECK` exige `completed_at` y `progress_pct = 100` para marcar `completada`, y no hay trigger que lo ponga. Se puede hacer desde el panel o con un trigger como el de `closed_at` del 13.
- **Responsable interno.** No hay columna para el responsable interno de STRATEC (`uuid`). Si se quiere asignar la acción a una persona del equipo, hace falta una columna nueva. Decisión del titular.

---

## Orden sugerido

1. **13-proyectos-panel.sql:** primero en `stratec-pruebas`, luego en producción. El módulo Proyectos funciona sin él, con los límites del punto 1.
2. **11-correcciones-auditoria.sql**, pendiente.
3. **Script de carga inicial de la biblioteca:** versión de metodología, escala con bandas, instrumentos básicos y catálogo de amenazas. Sin él, los módulos 2 a 4 no pueden registrar nada.
4. **Inmuebles a la base:** `study_objects`, `sites` y `areas`.
5. Módulos 2, 3 y 4, en ese orden.
