// Plantillas de documentos entregables de STRATEC.
// Cada plantilla define los bloques (apartados) del documento y su orden.
// El editor del dashboard y el generador de PDF leen esta misma definición.

import { PIPC_MORELOS, normalizePipc, pipcInicial, type PipcBlock, type PipcData } from "./pipc/plantilla";
// Catálogos y tipos del Diagnóstico Integral (M-DESR). Se importan del archivo
// de catálogos y no del barril @/lib/mdesr para no cargar el cliente de la base
// en el generador de PDF.
import { AVISO_ETICA, AVISO_PESTEL, AVISO_PRIVACIDAD_PERCEPCION, AVISO_PERCEPCION_RESULTADOS } from "./mdesr/catalogos";
import type { DimensionPestel, Giro, ModuloIntegral, ModuloOrigen, TipoDato } from "./mdesr/tipos";

export type { DimensionPestel, Giro, ModuloIntegral, ModuloOrigen, TipoDato };

export type Severity = "baja" | "media" | "alta" | "critica";
export type Priority = "alta" | "media" | "baja";
export type Term = "inmediato" | "corto" | "mediano" | "largo";
export type Verdict = "favorable" | "condicionado" | "no_favorable";

export interface Finding {
  id: string;
  area: string;
  description: string;
  severity: Severity;
  // ── Ficha ampliada del Diagnóstico Integral (opcionales) ──
  code?: string;
  threat?: string;
  evidence?: string;
  pestelDimension?: DimensionPestel | "";
  controls?: string;
  /** Brecha entre lo que existe y lo que haría falta. */
  gap?: string;
  vulnerability?: string;
  level?: RiskLevel | "";
  action?: string;
  responsible?: string;
  dueDate?: string; // YYYY-MM-DD
  indicator?: string;
  module?: ModuloOrigen | "";
  dataKind?: TipoDato | "";
}

export interface Risk {
  id: string;
  name: string;
  cause: string;
  consequence: string;
  probability: number; // 1-5
  impact: number; // 1-5
  controls: string;
  treatment: string;
  // ── Diagnóstico Integral (opcionales) ──
  /** Código o códigos de los hallazgos que originan el riesgo (H-01, H-03). */
  findingCode?: string;
  module?: ModuloOrigen | "";
  /** Escenario concreto, p. ej. "Intrusión fuera del horario". */
  scenario?: string;
  residualProbability?: number; // 1-5, 0 o ausente = sin residual
  residualImpact?: number;
  /** No hay datos suficientes para estimar la probabilidad: se dice en el documento. */
  noProbabilityData?: boolean;
}

export interface Action {
  id: string;
  action: string;
  priority: Priority;
  term: Term;
  responsible: string;
  // ── Plan de mejora del Diagnóstico Integral (opcionales) ──
  dueDate?: string; // YYYY-MM-DD
  resource?: string;
  indicator?: string;
  closureEvidence?: string;
}

/** Renglón del contexto PESTEL. */
export interface PestelRow {
  id: string;
  dimension: DimensionPestel;
  factor: string;
  evidence: string;
  effect: string;
  uncertainty: "" | "baja" | "media" | "alta";
  implication: string;
}

/** Datos propios del Diagnóstico Integral de Seguridad. */
export interface IntegralData {
  giro: Giro | "";
  modulos: ModuloIntegral[];
  ficha: {
    periodFrom?: string;
    periodTo?: string;
    responsible?: string;
    version?: string;
    circulation?: "restringida" | "interna" | "amplia";
    scopeIncluded?: string;
    scopeExcluded?: string;
  };
  pestel: PestelRow[];
  /** Diagnóstico del panel del que se trajeron los datos (si se usó "Traer del diagnóstico"). */
  assessmentId?: string;
}

/** Foto del registro fotográfico: solo el id de la evidencia y su leyenda (sin la imagen). */
export interface PhotoItem {
  evidenceId: string;
  /** Fecha de la foto (YYYY-MM-DD) o vacía. */
  date: string;
  caption: string;
  /** Va en el PDF. */
  include: boolean;
}

/** Renglón del registro fotográfico: un hallazgo con sus fotos de antes y después. */
export interface PhotoLogEntry {
  findingId: string;
  code: string;
  title: string;
  severity: Severity;
  before: PhotoItem[];
  after: PhotoItem[];
}

export interface DocumentMeta {
  /** Título personalizado que aparece en la portada (opcional) */
  title?: string;
  location?: string;
  visitDate?: string; // YYYY-MM-DD
  issueDate?: string; // YYYY-MM-DD
  consultant?: string;
  recipient?: string;
  /** Inmueble del módulo Inmuebles y plano: su plano va como anexo y de él se traen descripción y hallazgos. */
  inmuebleId?: string;
}

export interface DocumentData {
  meta: DocumentMeta;
  sections: Record<string, string>;
  findings: Finding[];
  risks: Risk[];
  actions: Action[];
  verdict?: Verdict;
  /** Datos propios del Programa Interno (solo en esa plantilla). */
  pipc?: PipcData;
  /** Datos del Diagnóstico Integral (solo en las plantillas con ficha integral o PESTEL). */
  integral?: IntegralData;
  /** Registro fotográfico (antes y después por hallazgo). */
  photoLog?: PhotoLogEntry[];
}

/** Condición para mostrar un bloque: si se indica, el bloque solo aparece con alguno de esos módulos o giros. */
export interface CondicionBloque {
  modulos?: ModuloIntegral[];
  giros?: Giro[];
}

export type Block = (
  | { type: "text"; key: string; title: string; hint: string; defaultText?: string }
  | { type: "findings"; title: string; hint: string; integral?: true }
  | { type: "risks"; title: string; hint: string; code?: string; integral?: true }
  | { type: "heatmap"; title: string; code?: string }
  | { type: "actions"; title: string; hint: string; code?: string; integral?: true }
  | { type: "verdict"; title: string; hint: string }
  | { type: "ficha_integral"; title: string; hint: string }
  | { type: "pestel"; title: string; hint: string }
  | { type: "photos"; title: string; hint: string }
  | PipcBlock
) & CondicionBloque;

export interface DocumentTemplate {
  id: string;
  /** Código del servicio del catálogo (quoteCatalog) */
  serviceCode: string;
  /** Prefijo del folio, p. ej. DIAG → DIAG-2026-001 */
  folioPrefix: string;
  name: string;
  description: string;
  blocks: Block[];
}

// ─── Textos base reutilizables (editables en cada documento) ───────────────

const METODOLOGIA_ISO31000 =
  "El presente trabajo se desarrolló conforme al proceso de gestión del riesgo de la norma ISO 31000:2018, que comprende el establecimiento del contexto, la identificación, el análisis y la valoración de los riesgos, así como la definición de su tratamiento.\n\n" +
  "El levantamiento de información se realizó mediante inspección física de las instalaciones, entrevistas con personal clave y revisión documental. Cada riesgo se analizó en función de su probabilidad de ocurrencia y del impacto que tendría sobre las personas, los bienes y la continuidad de las operaciones, en una escala de 1 a 5. El nivel de riesgo resulta del producto de ambos factores y se clasifica como Bajo (1–4), Medio (5–9), Alto (10–15) o Crítico (16–25).";

const CONCLUSIONES_HINT = "Síntesis del estado general, riesgos prioritarios y próximos pasos recomendados.";
const RESUMEN_HINT = "Una página como máximo: objetivo, principales hallazgos, nivel de riesgo general y recomendaciones clave.";

// ─── Diagnóstico Integral de Seguridad ──────────────────────────────────────

export const DIAGNOSTICO_INTEGRAL_ID = "diagnostico-integral";

const METODO_INTEGRAL =
  "El diagnóstico sigue el proceso de gestión del riesgo de la norma ISO 31000:2018: establecimiento del contexto, identificación, análisis y valoración de los riesgos, y definición de su tratamiento.\n\n" +
  "Técnicas de levantamiento:\n- Recorrido por las instalaciones y su entorno inmediato\n- Revisión documental\n- Entrevistas con personal clave\n- Encuesta de percepción\n- Observación directa\n- Análisis de incidentes registrados\n\n" +
  "Cada escenario se valora por su probabilidad y su impacto sobre las personas, los bienes y la operación, en una escala de 1 a 5 que se define antes de valorar. El nivel resulta del producto de ambos factores: Bajo (1–4), Medio (5–9), Alto (10–15) o Crítico (16–25). Cuando no hay datos suficientes para estimar la probabilidad, se indica en el escenario. El riesgo residual considera los controles existentes y su eficacia observada.\n\n" +
  "El análisis PESTEL da contexto; no sustituye la inspección ni la valoración de riesgos.";

const PERDIDAS_INTEGRAL =
  "Se revisaron los procesos donde pueden originarse pérdidas, con datos agregados:\n" +
  "- Recepción y almacenamiento\n- Traslados, conteos e inventarios\n- Devoluciones, cancelaciones y descuentos\n- Manejo de efectivo y cierre\n- Accesos de personal, proveedores y contratistas\n- Registro e investigación de diferencias\n\n" +
  "Se revisan procesos y datos agregados. No se señala ni acusa a personas.";

const PERCEPCION_INTEGRAL =
  "Resumen agregado del cuestionario de percepción y cultura de seguridad; el cuestionario completo va en los anexos. Se reportan el número de respuestas, la tasa de respuesta, el método y las fechas de aplicación.\n\n" +
  `${AVISO_PRIVACIDAD_PERCEPCION}\n\n${AVISO_PERCEPCION_RESULTADOS}`;

const PROTECCION_CIVIL_INTEGRAL =
  "Registra lo observado y lo que queda por validar. Clasificación según la normativa de Protección Civil del Estado de Morelos (riesgo ordinario o alto), por validar con la autoridad. No es una resolución de la autoridad ni sustituye los trámites que correspondan.\n\n" +
  "- Riesgos internos y externos\n- Organización (Unidad Interna o brigadas)\n- Equipos: extintores y detección de humo conforme a la NOM-002-STPS-2010, botiquín\n- Rutas de evacuación, salidas de emergencia y señalización\n- Capacitación y simulacros\n- Procedimientos de emergencia";

function DIAGNOSTICO_INTEGRAL_PLANTILLA(): DocumentTemplate {
  return {
    id: DIAGNOSTICO_INTEGRAL_ID,
    serviceCode: "STR-01",
    folioPrefix: "DINT",
    name: "Diagnóstico Integral de Seguridad",
    description:
      "Documento principal con contexto PESTEL, amenazas y escenarios, vulnerabilidades y controles, percepción y plan de mejora; agrega los módulos de prevención de pérdidas, percepción y Protección Civil según el giro.",
    blocks: [
      { type: "ficha_integral", title: "Portada y ficha técnica", hint: "Giro, módulos, periodo evaluado, responsable, versión, nivel de circulación y nota de alcance: qué se revisó y qué quedó fuera." },
      { type: "text", key: "resumen", title: "1. Resumen ejecutivo", hint: "De 3 a 5 prioridades, riesgos de atención inmediata, fortalezas, acciones y plazos, y limitaciones." },
      { type: "text", key: "alcance_metodo", title: "2. Alcance y método", hint: "Áreas, fechas, técnicas, fuentes y limitaciones.", defaultText: METODO_INTEGRAL },
      { type: "text", key: "perfil", title: "3. Perfil del inmueble y su entorno", hint: "Giro, horarios, aforo, áreas críticas, turnos, accesos y población usuaria. Registra lo observado; no conviertas impresiones en hechos." },
      { type: "pestel", title: "4. Contexto PESTEL", hint: "Factor, evidencia o fuente, efecto posible, incertidumbre e implicación, por dimensión." },
      { type: "text", key: "pestel_nota", title: "Lectura del contexto", hint: "Conclusiones del PESTEL para el inmueble.", defaultText: AVISO_PESTEL },
      { type: "text", key: "amenazas", title: "5. Incidentes, amenazas y escenarios", hint: "Separa el incidente registrado, el testimonio, la percepción y la hipótesis. Escenarios concretos, p. ej. «Intrusión fuera del horario» o «Conato de incendio en cocina»." },
      { type: "text", key: "criminologico", title: "Enfoque criminológico (oportunidad y CPTED)", hint: "Oportunidad (blanco, agresor motivado, falta de guardián); CPTED: vigilancia natural, control de accesos, refuerzo territorial y mantenimiento; patrones de incidentes con su fuente.", defaultText: AVISO_ETICA },
      { type: "findings", integral: true, title: "6. Evaluación de vulnerabilidades y controles", hint: "Área o proceso, condición observada, control existente, evidencia, brecha y prioridad. Cada hallazgo aparece una sola vez con su módulo de origen." },
      { type: "text", key: "perdidas", modulos: ["prevencion_perdidas"], title: "7. Prevención de pérdidas", hint: "Procesos y datos agregados; nunca se acusa a personas.", defaultText: PERDIDAS_INTEGRAL },
      { type: "text", key: "percepcion", modulos: ["percepcion_cultura"], title: "8. Percepción y cultura de seguridad", hint: "Resumen agregado por dimensión; el cuestionario va en los anexos.", defaultText: PERCEPCION_INTEGRAL },
      { type: "text", key: "proteccion_civil", modulos: ["proteccion_civil"], title: "9. Protección Civil", hint: "Indica lo observado y lo que queda por validar.", defaultText: PROTECCION_CIVIL_INTEGRAL },
      { type: "risks", integral: true, title: "10. Valoración y priorización", hint: "Hallazgo, escenario, probabilidad, impacto, control actual, prioridad y módulo de origen. Agrega el riesgo residual si se valoró, y marca cuando no hay datos para estimar la probabilidad." },
      { type: "heatmap", title: "Mapa de calor" },
      { type: "actions", integral: true, title: "11. Plan de mejora", hint: "Acción, responsable, plazo, recurso, indicador y evidencia de cierre. Se agrupa en inmediatas, corto plazo y seguimiento. Sin responsable y fecha, queda como observación." },
      { type: "photos", title: "Registro fotográfico", hint: "Por hallazgo, la foto de antes y la de después del cierre de la acción. Elige qué fotos van al documento. No se incluyen fotos retiradas ni con datos personales." },
      { type: "text", key: "anexos", title: "12. Anexos", hint: "Instrumentos, evidencia autorizada, mapas, listas, escalas, fuentes y limitaciones. Protege los datos personales." },
    ],
  };
}

// ─── Plantillas ─────────────────────────────────────────────────────────────

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  {
    id: "diagnostico-seguridad",
    serviceCode: "STR-01",
    folioPrefix: "DIAG",
    name: "Diagnóstico de Seguridad",
    description: "Evaluación integral del estado de seguridad de un inmueble u organización, con hallazgos, riesgos y recomendaciones.",
    blocks: [
      { type: "text", key: "resumen", title: "Resumen ejecutivo", hint: RESUMEN_HINT },
      { type: "text", key: "antecedentes", title: "Antecedentes y objetivo", hint: "Quién solicitó el diagnóstico, por qué y qué se busca obtener." },
      { type: "text", key: "metodologia", title: "Alcance y metodología", hint: "Áreas, instalaciones y periodo evaluados; cómo se levantó la información.", defaultText: METODOLOGIA_ISO31000 },
      { type: "text", key: "descripcion", title: "Descripción del inmueble y su entorno", hint: "Ubicación, uso, superficie, accesos, colindancias, horarios, población y contexto delictivo de la zona." },
      { type: "findings", title: "Hallazgos", hint: "Situaciones observadas que representan una vulnerabilidad o un incumplimiento." },
      { type: "risks", title: "Evaluación de riesgos", hint: "Riesgos derivados de los hallazgos, con su probabilidad e impacto." },
      { type: "heatmap", title: "Mapa de calor" },
      { type: "actions", title: "Recomendaciones", hint: "Medidas concretas, priorizadas y con plazo." },
      { type: "text", key: "conclusiones", title: "Conclusiones", hint: CONCLUSIONES_HINT },
    ],
  },
  DIAGNOSTICO_INTEGRAL_PLANTILLA(),
  {
    id: "analisis-riesgo",
    serviceCode: "STR-01.1",
    folioPrefix: "ARG",
    name: "Estudio y Análisis de Riesgo",
    description: "Identificación, análisis y valoración de riesgos conforme a ISO 31000, con mapa de calor y plan de tratamiento.",
    blocks: [
      { type: "text", key: "resumen", title: "Resumen ejecutivo", hint: RESUMEN_HINT },
      { type: "text", key: "objetivo", title: "Objetivo y alcance", hint: "Qué se analiza, para qué decisión y qué queda fuera del alcance." },
      { type: "text", key: "metodologia", title: "Metodología", hint: "Proceso y escalas utilizadas.", defaultText: METODOLOGIA_ISO31000 },
      { type: "text", key: "contexto", title: "Establecimiento del contexto", hint: "Contexto externo (entorno social, delictivo, político, económico, natural) e interno (organización, procesos, activos críticos)." },
      { type: "risks", title: "Identificación, análisis y valoración de riesgos", hint: "Un renglón por riesgo: causa, consecuencia, probabilidad, impacto y controles existentes." },
      { type: "heatmap", title: "Mapa de calor" },
      { type: "actions", title: "Plan de tratamiento", hint: "Acciones para evitar, reducir, transferir o aceptar cada riesgo." },
      { type: "text", key: "conclusiones", title: "Conclusiones", hint: CONCLUSIONES_HINT },
    ],
  },
  {
    id: "auditoria-seguridad",
    serviceCode: "STR-01.2",
    folioPrefix: "AUD",
    name: "Informe de Auditoría de Seguridad",
    description: "Verificación del cumplimiento de políticas, procedimientos y normas de seguridad, con no conformidades y acciones correctivas.",
    blocks: [
      { type: "text", key: "resumen", title: "Resumen ejecutivo", hint: RESUMEN_HINT },
      { type: "text", key: "objetivo", title: "Objetivo y alcance de la auditoría", hint: "Áreas, procesos y periodo auditados." },
      { type: "text", key: "criterios", title: "Criterios de auditoría", hint: "Normas, políticas internas, procedimientos y requisitos contra los que se evaluó." },
      { type: "findings", title: "Hallazgos y no conformidades", hint: "Cada desviación respecto a los criterios, con su nivel de riesgo." },
      { type: "actions", title: "Acciones correctivas", hint: "Corrección propuesta para cada no conformidad, con responsable y plazo." },
      { type: "text", key: "conclusiones", title: "Conclusiones", hint: CONCLUSIONES_HINT },
    ],
  },
  {
    id: "dictamen-seguridad",
    serviceCode: "STR-01.3",
    // Mismo id para no romper documentos guardados; los folios DICT ya emitidos no cambian.
    folioPrefix: "OTS",
    name: "Opinión técnica de seguridad",
    description: "Evaluación técnica de un inmueble o instalación con la opinión profesional de STRATEC: condiciones adecuadas, con observaciones o no adecuadas. No sustituye la resolución de la autoridad.",
    blocks: [
      { type: "text", key: "objeto", title: "Objeto de la opinión técnica", hint: "Qué se evalúa y a solicitud de quién." },
      { type: "text", key: "fundamento", title: "Fundamento y criterios", hint: "Normatividad, estándares y criterios técnicos aplicados." },
      { type: "text", key: "descripcion", title: "Descripción del inmueble o instalación", hint: "Ubicación, uso, características constructivas y de operación relevantes." },
      { type: "findings", title: "Observaciones", hint: "Condiciones verificadas durante la inspección." },
      { type: "verdict", title: "Determinación técnica", hint: "Conclusión técnica de STRATEC sobre las condiciones evaluadas. La resolución corresponde a la autoridad competente." },
      { type: "text", key: "condiciones", title: "Condiciones y recomendaciones", hint: "Condiciones que deben cumplirse (si es condicionado) y recomendaciones adicionales." },
    ],
  },
  {
    id: "plan-continuidad",
    serviceCode: "STR-02.2",
    folioPrefix: "BCP",
    name: "Plan de Continuidad de Operaciones",
    description: "Procesos críticos, escenarios de riesgo, estrategias de recuperación y procedimiento de activación.",
    blocks: [
      { type: "text", key: "resumen", title: "Resumen ejecutivo", hint: RESUMEN_HINT },
      { type: "text", key: "alcance", title: "Objetivo y alcance", hint: "Sedes, procesos y escenarios cubiertos por el plan." },
      { type: "text", key: "procesos", title: "Procesos críticos y tiempos de recuperación", hint: "Procesos esenciales, tiempo máximo tolerable de interrupción y recursos mínimos." },
      { type: "risks", title: "Escenarios de riesgo", hint: "Eventos que pueden interrumpir la operación." },
      { type: "heatmap", title: "Mapa de calor" },
      { type: "text", key: "estrategias", title: "Estrategias de continuidad", hint: "Alternativas de operación y recuperación por proceso." },
      { type: "text", key: "roles", title: "Roles y responsabilidades", hint: "Comité de crisis, líderes de recuperación y suplentes." },
      { type: "text", key: "activacion", title: "Activación y comunicación", hint: "Criterios de activación, cadena de llamadas y comunicación con partes interesadas." },
      { type: "actions", title: "Plan de implementación", hint: "Acciones para dejar el plan operativo: equipamiento, capacitación, pruebas." },
    ],
  },
  {
    id: "informe-tecnico",
    serviceCode: "STR-99",
    folioPrefix: "INF",
    name: "Informe técnico",
    description: "Formato libre para cualquier otro entregable: antecedentes, desarrollo, hallazgos y recomendaciones.",
    blocks: [
      { type: "text", key: "resumen", title: "Resumen ejecutivo", hint: RESUMEN_HINT },
      { type: "text", key: "antecedentes", title: "Antecedentes", hint: "Contexto y motivo del informe." },
      { type: "text", key: "desarrollo", title: "Desarrollo", hint: "Contenido principal del trabajo realizado." },
      { type: "findings", title: "Hallazgos", hint: "Observaciones relevantes." },
      { type: "actions", title: "Recomendaciones", hint: "Medidas propuestas." },
      { type: "text", key: "conclusiones", title: "Conclusiones", hint: CONCLUSIONES_HINT },
    ],
  },
  {
    id: "revision-programa-interno",
    serviceCode: "STR-02.3",
    folioPrefix: "REV",
    name: "Reporte de Revisión de Programa Interno",
    description: "Revisión documental del Programa Interno de Protección Civil: faltantes, inconsistencias, vencimientos y recomendaciones.",
    blocks: [
      { type: "text", key: "resumen", title: "Resumen ejecutivo", hint: "Estado general del programa y las correcciones más urgentes." },
      {
        type: "text",
        key: "alcance",
        title: "Alcance de la revisión",
        hint: "Documentos recibidos, versión y fecha del programa revisado.",
        defaultText:
          "La revisión se realizó de forma documental sobre la información proporcionada por el cliente. Comprende el Programa Interno de Protección Civil y sus anexos: Unidad Interna de Protección Civil, análisis de riesgos, procedimientos de emergencia, planos, programa de capacitación y registro de simulacros.",
      },
      { type: "findings", title: "Observaciones", hint: "Un renglón por faltante, inconsistencia o documento vencido, con su gravedad." },
      { type: "actions", title: "Recomendaciones", hint: "Corrección propuesta, prioridad y plazo." },
      { type: "text", key: "conclusiones", title: "Conclusiones", hint: CONCLUSIONES_HINT },
    ],
  },
  {
    id: "protocolo-seguridad",
    serviceCode: "STR-01.4",
    folioPrefix: "PROT",
    name: "Protocolo de Seguridad",
    description: "Protocolo de actuación a la medida: extorsión, fraude, amenazas, incidentes o violencia laboral.",
    blocks: [
      { type: "text", key: "objetivo", title: "Objetivo", hint: "Qué situación atiende el protocolo y qué busca proteger." },
      { type: "text", key: "alcance", title: "Alcance", hint: "Instalaciones, áreas y personal a quienes aplica." },
      { type: "text", key: "definiciones", title: "Definiciones", hint: "Términos clave para que todo el personal los entienda igual." },
      { type: "text", key: "responsables", title: "Responsables y funciones", hint: "Quién coordina, quién decide y quién ejecuta cada paso." },
      { type: "text", key: "procedimiento", title: "Procedimiento de actuación", hint: "Pasos numerados: cómo reconocer la situación, qué hacer y qué no hacer." },
      { type: "text", key: "comunicacion", title: "Comunicación y escalamiento", hint: "A quién avisar, en qué orden y por qué medio." },
      { type: "text", key: "registro", title: "Registro y seguimiento", hint: "Qué se documenta después del incidente y cómo se revisa el protocolo." },
      { type: "actions", title: "Recomendaciones de implementación", hint: "Difusión, capacitación y fechas de revisión." },
    ],
  },
  {
    id: "informe-nom-035",
    serviceCode: "STR-01.5",
    folioPrefix: "N035",
    name: "Informe NOM-035",
    description: "Resultados de los cuestionarios de la NOM-035-STPS-2018, política de prevención, protocolo de violencia laboral y medidas de control.",
    blocks: [
      { type: "text", key: "resumen", title: "Resumen ejecutivo", hint: "Nivel de riesgo general, áreas y factores con mayor riesgo y acciones prioritarias." },
      {
        type: "text",
        key: "alcance",
        title: "Alcance y metodología",
        hint: "Centro de trabajo, número de trabajadores, guías aplicadas, periodo y tasa de respuesta.",
        defaultText:
          "Se aplicaron en medios digitales las guías de referencia de la NOM-035-STPS-2018 que corresponden al número de trabajadores del centro de trabajo. Las respuestas son confidenciales y se reportan de forma agregada, por área y por factor de riesgo, conforme a los criterios de calificación de la propia norma.",
      },
      { type: "text", key: "traumaticos", title: "Acontecimientos traumáticos severos (guía I)", hint: "Número de trabajadores identificados y canalización recomendada, sin datos personales." },
      { type: "text", key: "resultados", title: "Resultados por factor y dominio de riesgo", hint: "Calificación final, por categoría, dominio y área (guía II o III)." },
      { type: "findings", title: "Hallazgos", hint: "Áreas, factores o prácticas que requieren atención." },
      { type: "text", key: "politica", title: "Política de prevención", hint: "Prevención de riesgos psicosociales, prevención de la violencia laboral y promoción del entorno organizacional favorable." },
      { type: "text", key: "protocolo", title: "Protocolo de violencia laboral y mecanismo de quejas", hint: "Cómo se recibe, investiga y resuelve una queja; confidencialidad y no represalias." },
      { type: "actions", title: "Programa de medidas de control", hint: "Acciones por área y factor, con responsable y plazo." },
      { type: "text", key: "conclusiones", title: "Conclusiones", hint: CONCLUSIONES_HINT },
    ],
  },
  PIPC_MORELOS,
];

export const findTemplate = (id: string) => {
  const real = TEMPLATE_ALIASES[id] ?? id;
  return DOCUMENT_TEMPLATES.find((t) => t.id === real);
};

// ─── Escalas y etiquetas ────────────────────────────────────────────────────

export const SEVERITY_LABEL: Record<Severity, string> = { baja: "Bajo", media: "Medio", alta: "Alto", critica: "Crítico" };
export const PRIORITY_LABEL: Record<Priority, string> = { alta: "Alta", media: "Media", baja: "Baja" };
export const TERM_LABEL: Record<Term, string> = {
  inmediato: "Inmediato (hasta 1 mes)",
  corto: "Corto (1–3 meses)",
  mediano: "Mediano (3–6 meses)",
  largo: "Largo (más de 6 meses)",
};
// Las claves se conservan por compatibilidad con documentos guardados; los
// textos evitan el lenguaje de resolución, que solo emite la autoridad.
export const VERDICT_LABEL: Record<Verdict, string> = {
  favorable: "Condiciones adecuadas",
  condicionado: "Adecuadas con observaciones",
  no_favorable: "Condiciones no adecuadas",
};

/** Ids anteriores de plantillas, para abrir documentos creados antes del cambio. */
const TEMPLATE_ALIASES: Record<string, string> = { "determinacion-seguridad": "dictamen-seguridad" };
export const PROBABILITY_LABEL = ["", "Rara", "Improbable", "Posible", "Probable", "Casi segura"];
export const IMPACT_LABEL = ["", "Insignificante", "Menor", "Moderado", "Mayor", "Catastrófico"];

export type RiskLevel = "bajo" | "medio" | "alto" | "critico";
export const riskScore = (r: Pick<Risk, "probability" | "impact">) => (r.probability || 0) * (r.impact || 0);
export const riskLevel = (score: number): RiskLevel =>
  score >= 16 ? "critico" : score >= 10 ? "alto" : score >= 5 ? "medio" : "bajo";
export const RISK_LEVEL_LABEL: Record<RiskLevel, string> = { bajo: "Bajo", medio: "Medio", alto: "Alto", critico: "Crítico" };

/** Colores de nivel (RGB) compartidos por el editor y el PDF. */
export const LEVEL_RGB: Record<RiskLevel, [number, number, number]> = {
  bajo: [76, 140, 92],
  medio: [214, 170, 58],
  alto: [214, 116, 44],
  critico: [168, 36, 46],
};
export const SEVERITY_TO_LEVEL: Record<Severity, RiskLevel> = { baja: "bajo", media: "medio", alta: "alto", critica: "critico" };

// ─── Datos iniciales ────────────────────────────────────────────────────────

const uid = () => Math.random().toString(36).slice(2, 10);

export const newFinding = (): Finding => ({ id: uid(), area: "", description: "", severity: "media" });
export const newRisk = (): Risk => ({ id: uid(), name: "", cause: "", consequence: "", probability: 3, impact: 3, controls: "", treatment: "" });
export const newAction = (): Action => ({ id: uid(), action: "", priority: "media", term: "corto", responsible: "" });
export const newPestelRow = (dimension: DimensionPestel): PestelRow => ({
  id: uid(), dimension, factor: "", evidence: "", effect: "", uncertainty: "", implication: "",
});

/** La plantilla lleva datos del Diagnóstico Integral (ficha integral o PESTEL). */
export const usaIntegral = (t: Pick<DocumentTemplate, "blocks">) => t.blocks.some((b) => b.type === "ficha_integral" || b.type === "pestel");

export const integralInicial = (): IntegralData => ({ giro: "", modulos: [], ficha: {}, pestel: [] });

const DIMENSIONES_VALIDAS: readonly string[] = ["politico", "economico", "social", "tecnologico", "ecologico", "legal"];
const MODULOS_VALIDOS: readonly string[] = ["vulnerabilidades_controles", "prevencion_perdidas", "percepcion_cultura", "proteccion_civil"];
const GIROS_VALIDOS: readonly string[] = ["comercio", "restaurante_hotel", "bodega_almacen", "plaza_comercial", "empresa_oficina", "instalacion_critica"];

/** Completa los datos integrales guardados (documentos viejos o con campos que falten). */
export function normalizeIntegral(raw: unknown): IntegralData {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<IntegralData>;
  return {
    giro: typeof d.giro === "string" && GIROS_VALIDOS.includes(d.giro) ? d.giro : "",
    modulos: Array.isArray(d.modulos) ? (d.modulos.filter((m) => MODULOS_VALIDOS.includes(m)) as ModuloIntegral[]) : [],
    ficha: d.ficha && typeof d.ficha === "object" ? { ...d.ficha } : {},
    pestel: Array.isArray(d.pestel)
      ? d.pestel
          .filter((r): r is PestelRow => !!r && typeof r === "object" && DIMENSIONES_VALIDAS.includes((r as PestelRow).dimension))
          .map((r) => ({ ...newPestelRow(r.dimension), ...r }))
      : [],
    ...(typeof d.assessmentId === "string" && d.assessmentId ? { assessmentId: d.assessmentId } : {}),
  };
}

const SEVERIDADES_VALIDAS: readonly string[] = ["baja", "media", "alta", "critica"];
const texto = (v: unknown) => (typeof v === "string" ? v : "");

function normalizePhotoItems(raw: unknown): PhotoItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is Record<string, unknown> => !!p && typeof p === "object" && typeof (p as PhotoItem).evidenceId === "string" && !!(p as PhotoItem).evidenceId)
    .map((p) => ({ evidenceId: p.evidenceId as string, date: texto(p.date), caption: texto(p.caption), include: p.include !== false }));
}

/** Completa el registro fotográfico guardado (descarta renglones mal formados). */
export function normalizePhotoLog(raw: unknown): PhotoLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e): e is Record<string, unknown> => !!e && typeof e === "object" && typeof (e as PhotoLogEntry).findingId === "string")
    .map((e) => ({
      findingId: e.findingId as string,
      code: texto(e.code),
      title: texto(e.title),
      severity: (SEVERIDADES_VALIDAS.includes(e.severity as string) ? e.severity : "media") as Severity,
      before: normalizePhotoItems(e.before),
      after: normalizePhotoItems(e.after),
    }));
}

/** Renglones del registro con al menos una foto elegida para el documento. */
export const photoLogConFotos = (log: PhotoLogEntry[] | undefined): PhotoLogEntry[] =>
  (log ?? []).filter((e) => e.before.some((p) => p.include) || e.after.some((p) => p.include));

/**
 * Si el bloque se muestra con los datos actuales: sin condición, siempre; con
 * módulos o giros, cuando alguno está elegido en la ficha integral.
 */
export function bloqueVisible(b: Block, d: Pick<DocumentData, "integral">): boolean {
  const mods = b.modulos ?? [];
  const giros = b.giros ?? [];
  if (!mods.length && !giros.length) return true;
  const elegidos = d.integral?.modulos ?? [];
  const giro = d.integral?.giro ?? "";
  return mods.some((m) => elegidos.includes(m)) || (!!giro && giros.includes(giro));
}

/** Título con número propio, p. ej. "4. Contexto PESTEL" → { n: 4, titulo: "Contexto PESTEL" }. */
export function separarNumero(title: string): { n: number | null; titulo: string } {
  const m = /^\s*(\d+)\.\s+([\s\S]*)$/.exec(title);
  return m ? { n: Number(m[1]), titulo: m[2] } : { n: null, titulo: title };
}

/** La plantilla numera sus apartados en el título (Diagnóstico Integral). */
export const numeraEnTitulo = (t: Pick<DocumentTemplate, "blocks">) =>
  t.blocks.some((b) => "title" in b && separarNumero(b.title).n !== null);

export interface ApartadoNumerado {
  /** Número que se imprime (consecutivo entre los visibles) o null si es un subapartado o la ficha. */
  numero: number | null;
  titulo: string;
  /** Subapartado del apartado numerado anterior (se imprime sin número). */
  sub: boolean;
}

/**
 * Numeración de una plantilla que numera en el título: los apartados con número
 * se renumeran en orden (si se ocultan módulos no quedan huecos); los demás son
 * subapartados del anterior. La ficha integral no lleva número. Recibe solo los
 * bloques que se van a mostrar.
 */
export function numerarApartados(blocks: Block[]): ApartadoNumerado[] {
  let n = 0;
  let hayPadre = false;
  return blocks.map((b) => {
    const titulo = "title" in b ? b.title : "";
    if (b.type === "ficha_integral") return { numero: null, titulo, sub: false };
    const s = separarNumero(titulo);
    if (s.n !== null) {
      n += 1;
      hayPadre = true;
      return { numero: n, titulo: s.titulo, sub: false };
    }
    return { numero: null, titulo, sub: hayPadre };
  });
}

export function emptyDocumentData(t: DocumentTemplate): DocumentData {
  const sections: Record<string, string> = {};
  for (const b of t.blocks) if (b.type === "text" || b.type === "apartado") sections[b.key] = b.defaultText ?? "";
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return {
    meta: { issueDate: iso, consultant: "", location: "", recipient: "" },
    sections,
    findings: [],
    risks: [],
    actions: [],
    verdict: t.blocks.some((b) => b.type === "verdict") ? "condicionado" : undefined,
    ...(t.blocks.some((b) => b.type === "apartado") ? { pipc: pipcInicial() } : {}),
    ...(usaIntegral(t) ? { integral: integralInicial() } : {}),
  };
}

/** Completa datos guardados con los campos que falten (documentos viejos o plantillas actualizadas). */
export function normalizeDocumentData(t: DocumentTemplate, raw: unknown): DocumentData {
  const base = emptyDocumentData(t);
  const d = (raw ?? {}) as Partial<DocumentData>;
  return {
    meta: { ...base.meta, ...(d.meta ?? {}) },
    sections: { ...base.sections, ...(d.sections ?? {}) },
    findings: Array.isArray(d.findings) ? d.findings : [],
    risks: Array.isArray(d.risks) ? d.risks : [],
    actions: Array.isArray(d.actions) ? d.actions : [],
    verdict: d.verdict ?? base.verdict,
    ...(base.pipc ? { pipc: normalizePipc(d.pipc) } : {}),
    ...(base.integral ? { integral: normalizeIntegral(d.integral) } : {}),
    ...(Array.isArray(d.photoLog) ? { photoLog: normalizePhotoLog(d.photoLog) } : {}),
  };
}
