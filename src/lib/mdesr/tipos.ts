// Tipos de M-DESR: filas con las columnas exactas del script 10 y, como
// opcionales, las columnas que agrega el script 15. Los tipos generados de
// Supabase todavía no incluyen estas tablas.
import type { Capability } from "@/lib/capabilities";

export type NivelRiesgo = "bajo" | "medio" | "alto" | "critico";
export type EstadoDiagnostico =
  | "borrador" | "enviado" | "en_revision" | "devuelto" | "revisado" | "validado" | "aprobado" | "cerrado" | "rechazado";
export type Origen = "consultor" | "cliente" | "diagnostico_web" | "ia_propuesta";
export type EstadoRevision = "propuesta" | "aceptada" | "editada" | "descartada";
export type Giro = "comercio" | "restaurante_hotel" | "bodega_almacen" | "plaza_comercial" | "empresa_oficina" | "instalacion_critica";
export type ModuloIntegral = "vulnerabilidades_controles" | "prevencion_perdidas" | "percepcion_cultura" | "proteccion_civil";
export type ModuloOrigen = "tronco" | ModuloIntegral;
export type TipoDato = "dato" | "percepcion" | "hipotesis" | "dato_faltante";
export type TipoEvidenciaAmenaza = "incidente_registrado" | "testimonio" | "percepcion" | "hipotesis";
export type DimensionPestel = "politico" | "economico" | "social" | "tecnologico" | "ecologico" | "legal";
export type Fenomeno =
  | "geologico" | "hidrometeorologico" | "quimico_tecnologico" | "sanitario_ecologico" | "socio_organizativo"
  | "astronomico" | "delictivo" | "informatico";
export type AccionFlujo =
  | "enviar" | "tomar_revision" | "revisar" | "devolver" | "corregir" | "validar" | "aprobar" | "rechazar" | "cerrar" | "reabrir";
export type Circulacion = "restringida" | "interna" | "amplia";
export type Tecnica = "recorrido" | "revision_documental" | "entrevistas" | "encuesta" | "observacion" | "analisis_incidentes";

/** Vista mdesr_project_overview. */
export interface ProyectoVisible {
  id: string; code: string; name: string; status: string; current_phase: number; sector_module: string;
  is_demo: boolean; client_id: string; client_name: string; start_date: string | null; target_end_date: string | null;
}
export interface ObjetoEstudio {
  id: string; client_id: string; name: string; object_type: string; sector_module: string; description: string | null;
  fixed_population: number | null; floating_population: number | null; operating_hours: string | null; is_demo: boolean;
}
export interface Sede { id: string; study_object_id: string; name: string; municipality: string | null; state: string | null; is_primary: boolean }
export interface Area { id: string; site_id: string; name: string; area_type: string; criticality: number | null }

export interface PerfilIntegral {
  version: 1;
  giro: Giro | null;
  modulos: ModuloIntegral[];
  ficha: {
    responsable?: string; version_doc?: string; circulacion?: Circulacion; periodo_desde?: string; periodo_hasta?: string;
    alcance_incluye?: string; alcance_excluye?: string;
  };
  metodo: { tecnicas?: Tecnica[]; areas_revisadas?: string; fuentes?: string; limitaciones?: string };
  perfil: { horarios?: string; aforo?: string; turnos?: string; accesos?: string; poblacion?: string; areas_criticas?: string; entorno?: string };
  percepcion?: {
    invitados?: number; respuestas?: number; metodo?: "en_linea" | "papel" | "entrevista" | "mixto";
    desde?: string; hasta?: string; aviso_privacidad?: boolean; notas?: string;
  };
  resumen?: { prioridades?: string; fortalezas?: string };
  /** Pasos o partes que no se revisaron, con motivo, quién y cuándo (ver omisiones.ts). */
  omisiones?: Partial<Record<string, RegistroOmision>>;
}
/** Registro de una parte omitida del trabajo. Nunca borra datos capturados. */
export interface RegistroOmision {
  motivo: string; por: string | null; fecha: string;
  /** Estado y notas que tenían las fases que esta omisión pasó a "No aplica" (para regresarlas al reactivar). */
  fasesPrevias?: Record<string, FasePrevia>;
}
export interface FasePrevia { status: string; notes: string | null }

export interface Diagnostico {
  id: string; project_id: string; study_object_id: string; code: string;
  kind: "diagnostico_inicial" | "rediagnostico" | "seguimiento"; previous_assessment_id: string | null;
  methodology_version_id: string; risk_scale_version_id: string; status: EstadoDiagnostico; revision_no: number;
  revision_started_at: string; fieldwork_start: string | null; fieldwork_end: string | null; summary: string | null;
  overall_level: NivelRiesgo | null; validation_basis: string | null; approval_basis: string | null; closed_at: string | null;
  created_by: string | null; created_at: string; updated_at: string;
  site_id?: string | null; integral_profile?: PerfilIntegral | null;
}
/** Diagnóstico del listado, con conteos y (con el 15) el nombre de la sede. */
export interface DiagnosticoResumen extends Diagnostico { hallazgos: number; escenarios: number; sede_nombre?: string | null }

export interface Pregunta {
  id: string; instrument_version_id: string; section_id: string; code: string; text: string; help_text: string | null;
  answer_type: "si_no_ns" | "escala_1_5" | "opcion_unica" | "opcion_multiple" | "numero" | "texto" | "fecha";
  options: unknown; is_critical: boolean; requires_evidence: boolean; sort_order: number;
}
export interface SeccionInstrumento { id: string; instrument_version_id: string; code: string; title: string; methodology_level: string; phase: number; sort_order: number }
export interface InstrumentoPublicado { instrumentId: string; code: string; name: string; versionId: string; versionLabel: string }
export interface Respuesta {
  id: string; assessment_id: string; question_id: string; area_id: string | null; answer_value: string | null;
  answer_numeric: number | null; answer_options: unknown; not_applicable: boolean; comment: string | null;
  origin: Origen; review_status: EstadoRevision;
}
export interface Fuente {
  id: string; project_id: string | null; institution: string; document_title: string; url: string | null;
  publication_date: string | null; period_covered: string | null; consulted_at: string; geographic_scope: string;
  reliability: "alta" | "media" | "baja"; source_type: string; notes: string | null;
}
export interface FactorPestel {
  id: string; assessment_id: string; dimension: DimensionPestel; title: string; description: string;
  effect: "amenaza" | "oportunidad" | "neutral"; relevance: number; time_horizon: string | null; trend: string | null;
  has_statistics: boolean; origin: Origen; review_status: EstadoRevision;
  evidence_note?: string | null; uncertainty?: "baja" | "media" | "alta" | null; implication?: string | null;
}
export interface Amenaza {
  id: string; assessment_id: string; threat_catalog_id: string | null; name: string; phenomenon: Fenomeno;
  description: string | null; is_intentional: boolean; pestel_factor_id: string | null; has_statistics: boolean;
  origin: Origen; review_status: EstadoRevision; evidence_kind?: TipoEvidenciaAmenaza | null;
}
export interface FichaJson {
  evidencia?: string; controles?: string; amenaza?: string; dimension_pestel?: DimensionPestel; pestel_factor_id?: string;
  brecha?: string; modulos_relacionados?: ModuloOrigen[];
}
export interface Hallazgo {
  id: string; assessment_id: string; code: string; title: string; description: string;
  finding_type: "vulnerabilidad_observada" | "incumplimiento" | "buena_practica" | "observacion" | "oportunidad_mejora";
  severity: "baja" | "media" | "alta" | "critica" | null; area_id: string | null; asset_id: string | null;
  question_id: string | null; criterion_id: string | null; observed_at: string | null; origin: Origen; review_status: EstadoRevision;
  source_module?: ModuloOrigen | null; data_kind?: TipoDato | null; ficha?: FichaJson | null;
}
export interface Vulnerabilidad {
  id: string; assessment_id: string; code: string; description: string;
  vulnerability_type: "fisica" | "organizacional" | "tecnologica" | "procedimental" | "humana" | "entorno";
  area_id: string | null; asset_id: string | null; origin: Origen; review_status: EstadoRevision;
}
export interface Control {
  id: string; assessment_id: string; code: string; name: string; description: string | null;
  control_nature: "preventivo" | "detectivo" | "correctivo" | "disuasivo";
  control_line: "organizacional" | "fisico" | "tecnologico" | "procedimental" | "capacitacion";
  status: "existente" | "propuesto"; area_id: string | null; asset_id: string | null; origin: Origen; review_status: EstadoRevision;
}
export interface RevisionEficacia {
  id: string; control_id: string; rating: "inexistente" | "deficiente" | "parcial" | "adecuada" | "efectiva";
  method: "observacion" | "prueba" | "entrevista" | "revision_documental"; justification: string; evidence_id: string | null;
  evaluated_by: string; evaluated_at: string;
}
export interface Escenario {
  id: string; assessment_id: string; code: string; title: string; threat_id: string; cause: string | null;
  description: string | null; consequence: string; area_id: string | null; priority_rank: number | null;
  origin: Origen; review_status: EstadoRevision;
}
export interface EvaluacionRiesgo {
  id: string; risk_scenario_id: string; assessment_id: string; assessment_revision_no: number;
  evaluation_type: "inherente" | "residual"; probability: number; impact: number; score: number; calculated_level: NivelRiesgo;
  affects_life: boolean; requires_evacuation: boolean; structural_integrity: boolean; legal_compliance: boolean;
  final_level: NivelRiesgo; escalation_applied: string[]; justification: string; supersedes_id: string | null;
  is_current: boolean; evaluated_by: string; evaluated_at: string;
}
export interface Tratamiento {
  id: string; risk_scenario_id: string; strategy: "evitar" | "reducir_probabilidad" | "reducir_impacto" | "compartir" | "aceptar";
  description: string; justification: string | null; target_level: NivelRiesgo | null; owner_party: "cliente" | "stratec" | "tercero";
  origin: Origen; review_status: EstadoRevision;
}
export interface Recomendacion {
  id: string; assessment_id: string; code: string; title: string; description: string; solution_line: Control["control_line"];
  priority: "alta" | "media" | "baja"; term: "inmediato" | "corto" | "mediano" | "largo"; service_code: string | null;
  origin: Origen; review_status: EstadoRevision;
}
export interface Accion {
  id: string; project_id: string; recommendation_id: string; treatment_id: string | null; title: string; description: string | null;
  responsible_party: "cliente" | "stratec" | "tercero"; responsible_name: string | null; due_date: string | null;
  status: "pendiente" | "en_proceso" | "completada" | "cancelada"; progress_pct: number; completed_at: string | null;
  verification_note: string | null; created_at: string; updated_at: string;
  resource?: string | null; indicator_note?: string | null; closure_evidence?: string | null;
}
export interface Indicador {
  id: string; project_id: string; code: string; name: string; description: string | null; formula: string | null;
  unit: string | null; target_value: number | null; direction: "mayor_mejor" | "menor_mejor";
  frequency: "mensual" | "trimestral" | "semestral" | "anual" | "por_evento"; recommendation_id: string | null;
  risk_scenario_id: string | null; active: boolean;
}
export interface Medicion { id: string; indicator_id: string; period_start: string; period_end: string; value: number; data_source: string | null; notes: string | null; measured_at: string }
export interface Seguimiento {
  id: string; project_id: string; assessment_id: string | null; review_type: "seguimiento" | "revision_periodica" | "post_incidente" | "cierre";
  review_date: string; summary: string; conclusions: string | null; next_review_date: string | null; reviewed_by: string; created_at: string;
}
export interface Evidencia {
  id: string; project_id: string; assessment_id: string | null; storage_path: string; original_filename: string | null;
  mime_type: string; size_bytes: number | null; sha256: string | null;
  evidence_type: "foto" | "video" | "audio" | "documento" | "captura_pantalla" | "plano"; captured_at: string | null;
  captured_by: string; description: string | null; contains_personal_data: boolean; status: "activa" | "retirada"; created_at: string;
}
export interface RegistroAprobacion {
  id: number; subject_revision_no: number; action: string; decision: string | null; comments: string | null;
  actor_id: string | null; authority_basis: string; created_at: string;
}
export interface Comentario {
  id: string; assessment_id: string | null; subject_revision_no: number; target_table: string | null; target_id: string | null;
  body: string; status: "abierta" | "atendida" | "descartada"; author_id: string; created_at: string;
}
export interface Visita { id: number; project_id: string; assessment_id: string | null; entry_type: string; occurred_at: string; summary: string; details: string | null; author_id: string }
export interface AmenazaCatalogo { id: string; code: string; name: string; phenomenon: Fenomeno; description: string | null; sector_modules: string[] }
export interface NivelEscala { axis: "probabilidad" | "impacto"; value: number; label: string; descriptor: string | null }
export interface Banda { level_code: NivelRiesgo; label: string; min_score: number; max_score: number; color_hex: string | null; required_response: string | null }
export interface Biblioteca {
  metodologia: { id: string; label: string } | null;
  escala: { versionId: string; label: string; niveles: NivelEscala[]; bandas: Banda[] } | null;
  instrumentos: InstrumentoPublicado[];
  amenazas: AmenazaCatalogo[];
}
/** columnas = true si existen las columnas del script 15. */
export interface Extras15 { columnas: boolean }
/** Liga entre dos registros: a = primera columna de la tabla de liga, b = segunda. */
export type Liga = { a: string; b: string; detalle?: string | null };

export interface Expediente {
  diagnostico: Diagnostico; proyecto: ProyectoVisible | null; objeto: ObjetoEstudio | null; sede: Sede | null; sedes: Sede[]; areas: Area[];
  instrumentos: InstrumentoPublicado[]; secciones: SeccionInstrumento[]; preguntas: Pregunta[]; respuestas: Respuesta[];
  factores: FactorPestel[]; fuentes: Fuente[]; factorFuentes: Liga[]; amenazas: Amenaza[]; amenazaFuentes: Liga[];
  hallazgos: Hallazgo[]; vulnerabilidades: Vulnerabilidad[]; vulnHallazgos: Liga[]; evidencias: Evidencia[]; hallazgoEvidencias: Liga[];
  controles: Control[]; eficacias: RevisionEficacia[]; escenarios: Escenario[];
  escHallazgos: Liga[]; escVulns: Liga[]; escControles: Liga[]; evaluaciones: EvaluacionRiesgo[];
  evalControles: { risk_evaluation_id: string; control_id: string; effectiveness_review_id: string | null }[];
  tratamientos: Tratamiento[]; recomendaciones: Recomendacion[]; tratRecs: Liga[]; recHallazgos: Liga[];
  acciones: Accion[]; accionEvidencias: Liga[]; indicadores: Indicador[]; mediciones: Medicion[]; seguimientos: Seguimiento[];
  aprobaciones: RegistroAprobacion[]; comentarios: Comentario[]; visitas: Visita[]; extras: Extras15;
}
export type ParteExpediente = "cuestionario" | "pestel" | "amenazas" | "hallazgos" | "riesgos" | "tratamiento" | "evidencias" | "flujo";

export interface FichaHallazgo {
  id: string; codigo: string; titulo: string; area: string; amenaza: string; evidencia: string; dimensionPestel: DimensionPestel | null;
  controles: string; vulnerabilidad: string; nivel: NivelRiesgo | null; severidad: Hallazgo["severity"]; accion: string;
  responsable: string; plazo: string | null; indicador: string; modulo: ModuloOrigen | null; tipoDato: TipoDato | null;
  escenarios: string[]; modulosRelacionados: ModuloOrigen[];
}
export interface FilaMatriz {
  escenario: Escenario; amenaza: Amenaza | null; hallazgos: Hallazgo[]; controles: Control[];
  inherente: EvaluacionRiesgo | null; residual: EvaluacionRiesgo | null; nivel: NivelRiesgo | null; modulo: ModuloOrigen | null;
  /** Solo en la vista global de riesgos. */
  diagnostico?: { id: string; code: string; project_id?: string };
}
export type Sesion = { userId?: string; roles: readonly string[]; hasCapability: (c: Capability) => boolean };

// ── Columnas que se leen de cada tabla ──────────────────────────────────────
export const COLUMNAS = {
  mdesr_project_overview: "id, code, name, status, current_phase, sector_module, is_demo, client_id, client_name, start_date, target_end_date",
  study_objects: "id, client_id, name, object_type, sector_module, description, fixed_population, floating_population, operating_hours, is_demo",
  sites: "id, study_object_id, name, municipality, state, is_primary",
  areas: "id, site_id, name, area_type, criticality",
  assessments:
    "id, project_id, study_object_id, code, kind, previous_assessment_id, methodology_version_id, risk_scale_version_id, status, revision_no, revision_started_at, fieldwork_start, fieldwork_end, summary, overall_level, validation_basis, approval_basis, closed_at, created_by, created_at, updated_at",
  instrument_sections: "id, instrument_version_id, code, title, methodology_level, phase, sort_order",
  questions: "id, instrument_version_id, section_id, code, text, help_text, answer_type, options, is_critical, requires_evidence, sort_order",
  responses: "id, assessment_id, question_id, area_id, answer_value, answer_numeric, answer_options, not_applicable, comment, origin, review_status",
  information_sources:
    "id, project_id, institution, document_title, url, publication_date, period_covered, consulted_at, geographic_scope, reliability, source_type, notes",
  pestel_factors: "id, assessment_id, dimension, title, description, effect, relevance, time_horizon, trend, has_statistics, origin, review_status",
  threats: "id, assessment_id, threat_catalog_id, name, phenomenon, description, is_intentional, pestel_factor_id, has_statistics, origin, review_status",
  findings: "id, assessment_id, code, title, description, finding_type, severity, area_id, asset_id, question_id, criterion_id, observed_at, origin, review_status",
  vulnerabilities: "id, assessment_id, code, description, vulnerability_type, area_id, asset_id, origin, review_status",
  controls: "id, assessment_id, code, name, description, control_nature, control_line, status, area_id, asset_id, origin, review_status",
  control_effectiveness_reviews: "id, control_id, rating, method, justification, evidence_id, evaluated_by, evaluated_at",
  risk_scenarios: "id, assessment_id, code, title, threat_id, cause, description, consequence, area_id, priority_rank, origin, review_status",
  risk_evaluations:
    "id, risk_scenario_id, assessment_id, assessment_revision_no, evaluation_type, probability, impact, score, calculated_level, affects_life, requires_evacuation, structural_integrity, legal_compliance, final_level, escalation_applied, justification, supersedes_id, is_current, evaluated_by, evaluated_at",
  treatments: "id, risk_scenario_id, strategy, description, justification, target_level, owner_party, origin, review_status",
  recommendations: "id, assessment_id, code, title, description, solution_line, priority, term, service_code, origin, review_status",
  action_items:
    "id, project_id, recommendation_id, treatment_id, title, description, responsible_party, responsible_name, due_date, status, progress_pct, completed_at, verification_note, created_at, updated_at",
  indicators: "id, project_id, code, name, description, formula, unit, target_value, direction, frequency, recommendation_id, risk_scenario_id, active",
  indicator_measurements: "id, indicator_id, period_start, period_end, value, data_source, notes, measured_at",
  followup_reviews: "id, project_id, assessment_id, review_type, review_date, summary, conclusions, next_review_date, reviewed_by, created_at",
  evidence:
    "id, project_id, assessment_id, storage_path, original_filename, mime_type, size_bytes, sha256, evidence_type, captured_at, captured_by, description, contains_personal_data, status, created_at",
  approval_records: "id, subject_revision_no, action, decision, comments, actor_id, authority_basis, created_at",
  review_comments: "id, assessment_id, subject_revision_no, target_table, target_id, body, status, author_id, created_at",
  project_log_entries: "id, project_id, assessment_id, entry_type, occurred_at, summary, details, author_id",
  threat_catalog: "id, code, name, phenomenon, description, sector_modules",
} as const;
export type TablaMdesr = keyof typeof COLUMNAS;

/** Columnas que agrega el script 15, por tabla. */
export const EXTRAS_15 = {
  assessments: ["site_id", "integral_profile"],
  findings: ["source_module", "data_kind", "ficha"],
  threats: ["evidence_kind"],
  pestel_factors: ["evidence_note", "uncertainty", "implication"],
  action_items: ["resource", "indicator_note", "closure_evidence"],
} as const;

/** Columnas con las del script 15 (solo las tablas que cambian). */
export const COLUMNAS_15 = {
  assessments: `${COLUMNAS.assessments}, ${EXTRAS_15.assessments.join(", ")}`,
  findings: `${COLUMNAS.findings}, ${EXTRAS_15.findings.join(", ")}`,
  threats: `${COLUMNAS.threats}, ${EXTRAS_15.threats.join(", ")}`,
  pestel_factors: `${COLUMNAS.pestel_factors}, ${EXTRAS_15.pestel_factors.join(", ")}`,
  action_items: `${COLUMNAS.action_items}, ${EXTRAS_15.action_items.join(", ")}`,
} as const;

/** Columnas de una tabla según haya o no columnas del 15. */
export function columnas(tabla: TablaMdesr, extras: Extras15 | null | undefined): string {
  if (extras?.columnas && tabla in COLUMNAS_15) return COLUMNAS_15[tabla as keyof typeof COLUMNAS_15];
  return COLUMNAS[tabla];
}
