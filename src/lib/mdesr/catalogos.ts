// Catálogos de M-DESR con sus etiquetas en español. Los valores (id) son los
// mismos de los CHECK del script 10 y del 15. Cada catálogo trae label(id).
import type {
  AccionFlujo, Circulacion, DimensionPestel, EstadoDiagnostico, Fenomeno, Giro, ModuloIntegral, ModuloOrigen,
  Tecnica, TipoDato, TipoEvidenciaAmenaza,
} from "./tipos";

export type Catalogo<T extends { id: string; label: string }> = readonly T[] & {
  /** Etiqueta del id; si no existe, el id tal cual (vacío si es nulo). */
  label: (id: string | null | undefined) => string;
};

/** Arma un catálogo con su función label(id). */
export function catalogo<T extends { id: string; label: string }>(items: readonly T[]): Catalogo<T> {
  const lista = [...items] as T[] & { label?: (id: string | null | undefined) => string };
  lista.label = (id) => (id == null ? "" : items.find((i) => i.id === id)?.label ?? id);
  return lista as unknown as Catalogo<T>;
}

type Opcion<T extends string = string> = { id: T; label: string };

// ── Giros y módulos del Diagnóstico Integral ────────────────────────────────
export const GIROS = catalogo<{
  id: Giro; label: string; sector: "empresarial_institucional" | "instalaciones_estrategicas";
  modulosSugeridos: ModuloIntegral[]; instrumento: string;
}>([
  { id: "comercio", label: "Pequeño negocio o retail", sector: "empresarial_institucional",
    modulosSugeridos: ["vulnerabilidades_controles", "prevencion_perdidas"], instrumento: "DIS-G-COM" },
  { id: "restaurante_hotel", label: "Restaurante u hotel", sector: "empresarial_institucional",
    modulosSugeridos: ["vulnerabilidades_controles", "prevencion_perdidas", "proteccion_civil"], instrumento: "DIS-G-REST" },
  { id: "bodega_almacen", label: "Bodega o almacén", sector: "empresarial_institucional",
    modulosSugeridos: ["vulnerabilidades_controles", "prevencion_perdidas"], instrumento: "DIS-G-BOD" },
  { id: "plaza_comercial", label: "Plaza comercial", sector: "empresarial_institucional",
    modulosSugeridos: ["vulnerabilidades_controles", "prevencion_perdidas", "proteccion_civil"], instrumento: "DIS-G-PLAZA" },
  { id: "empresa_oficina", label: "Empresa u oficina", sector: "empresarial_institucional",
    modulosSugeridos: ["vulnerabilidades_controles", "percepcion_cultura"], instrumento: "DIS-G-OFI" },
  { id: "instalacion_critica", label: "Aeropuerto o instalación crítica", sector: "instalaciones_estrategicas",
    modulosSugeridos: ["vulnerabilidades_controles", "proteccion_civil"], instrumento: "DIS-G-CRIT" },
]);

export const AVISO_PRIVACIDAD_PERCEPCION =
  "La participación es voluntaria. Se explica el propósito, cómo se usarán las respuestas y quién tendrá acceso. " +
  "No se piden nombres y los resultados se reportan agrupados, sin cruzar grupos pequeños (menos de 5 respuestas).";

export const MODULOS_INTEGRALES = catalogo<{
  id: ModuloIntegral; label: string; descripcion: string; instrumento: "DIS-VUL" | "DIS-PP" | "DIS-PERC" | "DIS-PC"; aviso?: string;
}>([
  { id: "vulnerabilidades_controles", label: "Evaluación de vulnerabilidades y controles", instrumento: "DIS-VUL",
    descripcion: "Controles físicos, tecnológicos y organizacionales: qué existe, cómo funciona y qué brecha queda." },
  { id: "prevencion_perdidas", label: "Análisis de prevención de pérdidas", instrumento: "DIS-PP",
    descripcion: "Recepción, inventarios, caja, accesos de proveedores y registro de diferencias.",
    aviso: "Se revisan procesos y datos agregados. No se señala ni acusa a personas." },
  { id: "percepcion_cultura", label: "Diagnóstico de percepción y cultura de seguridad", instrumento: "DIS-PERC",
    descripcion: "Cuestionario breve sobre entorno, conocimiento, confianza, prácticas, barreras, inclusión y conductas preventivas.",
    aviso: AVISO_PRIVACIDAD_PERCEPCION },
  { id: "proteccion_civil", label: "Evaluación de Protección Civil", instrumento: "DIS-PC",
    descripcion: "Riesgos internos y externos, organización, equipos, rutas, capacitación, simulacros y procedimientos.",
    aviso: "Registra lo observado y lo que queda por validar. No es una resolución de la autoridad ni sustituye los trámites de Protección Civil del Estado de Morelos." },
]);

export const MODULOS_ORIGEN = catalogo<Opcion<ModuloOrigen>>([
  { id: "tronco", label: "Tronco común" },
  ...MODULOS_INTEGRALES.map((m) => ({ id: m.id, label: m.label })),
]);

// ── PESTEL, tipos de dato y evidencia ───────────────────────────────────────
export const DIMENSIONES_PESTEL = catalogo<{ id: DimensionPestel; letra: string; label: string; ayuda: string }>([
  { id: "politico", letra: "P", label: "Político", ayuda: "Gobierno, coordinación con autoridades, programas públicos y decisiones locales que influyen en la seguridad." },
  { id: "economico", letra: "E", label: "Económico", ayuda: "Actividad económica de la zona, empleo, comercio y manejo de efectivo o mercancía." },
  { id: "social", letra: "S", label: "Social", ayuda: "Población, convivencia, afluencia, percepción del entorno y organización vecinal." },
  { id: "tecnologico", letra: "T", label: "Tecnológico", ayuda: "Sistemas, comunicaciones, videovigilancia, alarmas y dependencia de la tecnología." },
  { id: "ecologico", letra: "E", label: "Ecológico", ayuda: "Clima, lluvias, cauces, taludes, sismicidad y condiciones del entorno natural." },
  { id: "legal", letra: "L", label: "Legal", ayuda: "Normas y obligaciones aplicables, como Protección Civil y NOM-002-STPS-2010." },
]);

export const TIPOS_DATO = catalogo<Opcion<TipoDato>>([
  { id: "dato", label: "Dato verificado" },
  { id: "percepcion", label: "Percepción" },
  { id: "hipotesis", label: "Hipótesis" },
  { id: "dato_faltante", label: "Dato faltante" },
]);

export const TIPOS_EVIDENCIA_AMENAZA = catalogo<Opcion<TipoEvidenciaAmenaza>>([
  { id: "incidente_registrado", label: "Incidente registrado" },
  { id: "testimonio", label: "Testimonio" },
  { id: "percepcion", label: "Percepción" },
  { id: "hipotesis", label: "Hipótesis" },
]);

export const EFECTOS_PESTEL = catalogo<Opcion<"amenaza" | "oportunidad" | "neutral">>([
  { id: "amenaza", label: "Amenaza" },
  { id: "oportunidad", label: "Oportunidad" },
  { id: "neutral", label: "Neutral" },
]);
export const INCERTIDUMBRES = catalogo<Opcion<"baja" | "media" | "alta">>([
  { id: "baja", label: "Bajo" },
  { id: "media", label: "Medio" },
  { id: "alta", label: "Alto" },
]);
export const HORIZONTES = catalogo<Opcion<"corto" | "mediano" | "largo">>([
  { id: "corto", label: "Corto plazo" },
  { id: "mediano", label: "Mediano plazo" },
  { id: "largo", label: "Largo plazo" },
]);
export const TENDENCIAS = catalogo<Opcion<"al_alza" | "estable" | "a_la_baja" | "incierta">>([
  { id: "al_alza", label: "Al alza" },
  { id: "estable", label: "Estable" },
  { id: "a_la_baja", label: "A la baja" },
  { id: "incierta", label: "Incierta" },
]);

// ── Amenazas, hallazgos, vulnerabilidades y controles ──────────────────────
export const FENOMENOS = catalogo<Opcion<Fenomeno>>([
  { id: "delictivo", label: "Delictivo" },
  { id: "geologico", label: "Geológico" },
  { id: "hidrometeorologico", label: "Hidrometeorológico" },
  { id: "quimico_tecnologico", label: "Químico-tecnológico" },
  { id: "sanitario_ecologico", label: "Sanitario-ecológico" },
  { id: "socio_organizativo", label: "Socio-organizativo" },
  { id: "astronomico", label: "Astronómico" },
  { id: "informatico", label: "Informático" },
]);

export const TIPOS_HALLAZGO = catalogo<Opcion<"vulnerabilidad_observada" | "incumplimiento" | "buena_practica" | "observacion" | "oportunidad_mejora">>([
  { id: "vulnerabilidad_observada", label: "Vulnerabilidad observada" },
  { id: "incumplimiento", label: "Incumplimiento" },
  { id: "observacion", label: "Observación" },
  { id: "oportunidad_mejora", label: "Oportunidad de mejora" },
  { id: "buena_practica", label: "Buena práctica" },
]);

export const SEVERIDADES = catalogo<Opcion<"baja" | "media" | "alta" | "critica">>([
  { id: "baja", label: "Bajo" },
  { id: "media", label: "Medio" },
  { id: "alta", label: "Alto" },
  { id: "critica", label: "Crítico" },
]);

export const TIPOS_VULNERABILIDAD = catalogo<Opcion<"fisica" | "organizacional" | "tecnologica" | "procedimental" | "humana" | "entorno">>([
  { id: "fisica", label: "Física" },
  { id: "organizacional", label: "Organizacional" },
  { id: "tecnologica", label: "Tecnológica" },
  { id: "procedimental", label: "Procedimental" },
  { id: "humana", label: "Humana" },
  { id: "entorno", label: "Del entorno" },
]);

export const NATURALEZAS_CONTROL = catalogo<Opcion<"preventivo" | "detectivo" | "correctivo" | "disuasivo">>([
  { id: "preventivo", label: "Preventivo" },
  { id: "detectivo", label: "Detectivo" },
  { id: "correctivo", label: "Correctivo" },
  { id: "disuasivo", label: "Disuasivo" },
]);

/** Líneas de solución (C-10); también la línea del control. */
export const LINEAS_SOLUCION = catalogo<Opcion<"organizacional" | "fisico" | "tecnologico" | "procedimental" | "capacitacion">>([
  { id: "organizacional", label: "Organizacional" },
  { id: "fisico", label: "Física" },
  { id: "tecnologico", label: "Tecnológica" },
  { id: "procedimental", label: "Procedimental" },
  { id: "capacitacion", label: "Capacitación" },
]);

export const ESTADOS_CONTROL = catalogo<Opcion<"existente" | "propuesto">>([
  { id: "existente", label: "Existente" },
  { id: "propuesto", label: "Propuesto" },
]);

export const CALIFICACIONES_EFICACIA = catalogo<Opcion<"inexistente" | "deficiente" | "parcial" | "adecuada" | "efectiva">>([
  { id: "inexistente", label: "Inexistente" },
  { id: "deficiente", label: "Deficiente" },
  { id: "parcial", label: "Parcial" },
  { id: "adecuada", label: "Adecuada" },
  { id: "efectiva", label: "Efectiva" },
]);
/** Calificaciones que respaldan una residual menor que la inherente. */
export const EFICACIAS_QUE_RESPALDAN: readonly string[] = ["parcial", "adecuada", "efectiva"];

export const METODOS_EFICACIA = catalogo<Opcion<"observacion" | "prueba" | "entrevista" | "revision_documental">>([
  { id: "observacion", label: "Observación" },
  { id: "prueba", label: "Prueba" },
  { id: "entrevista", label: "Entrevista" },
  { id: "revision_documental", label: "Revisión documental" },
]);

// ── Tratamiento y seguimiento ──────────────────────────────────────────────
export const ESTRATEGIAS = catalogo<Opcion<"evitar" | "reducir_probabilidad" | "reducir_impacto" | "compartir" | "aceptar">>([
  { id: "evitar", label: "Evitar" },
  { id: "reducir_probabilidad", label: "Reducir la probabilidad" },
  { id: "reducir_impacto", label: "Reducir el impacto" },
  { id: "compartir", label: "Compartir" },
  { id: "aceptar", label: "Aceptar" },
]);

export const PRIORIDADES = catalogo<Opcion<"alta" | "media" | "baja">>([
  { id: "alta", label: "Alto" },
  { id: "media", label: "Medio" },
  { id: "baja", label: "Bajo" },
]);

export const PLAZOS = catalogo<Opcion<"inmediato" | "corto" | "mediano" | "largo">>([
  { id: "inmediato", label: "Inmediato" },
  { id: "corto", label: "Corto plazo" },
  { id: "mediano", label: "Mediano plazo" },
  { id: "largo", label: "Largo plazo" },
]);

export const ESTADOS_ACCION = catalogo<Opcion<"pendiente" | "en_proceso" | "completada" | "cancelada">>([
  { id: "pendiente", label: "Pendiente" },
  { id: "en_proceso", label: "En proceso" },
  { id: "completada", label: "Completada" },
  { id: "cancelada", label: "Cancelada" },
]);

export const RESPONSABLES = catalogo<Opcion<"cliente" | "stratec" | "tercero">>([
  { id: "cliente", label: "Cliente" },
  { id: "stratec", label: "STRATEC" },
  { id: "tercero", label: "Tercero" },
]);

export const FRECUENCIAS = catalogo<Opcion<"mensual" | "trimestral" | "semestral" | "anual" | "por_evento">>([
  { id: "mensual", label: "Mensual" },
  { id: "trimestral", label: "Trimestral" },
  { id: "semestral", label: "Semestral" },
  { id: "anual", label: "Anual" },
  { id: "por_evento", label: "Por evento" },
]);

export const DIRECCIONES_INDICADOR = catalogo<Opcion<"mayor_mejor" | "menor_mejor">>([
  { id: "mayor_mejor", label: "Más alto es mejor" },
  { id: "menor_mejor", label: "Más bajo es mejor" },
]);

export const TIPOS_SEGUIMIENTO = catalogo<Opcion<"seguimiento" | "revision_periodica" | "post_incidente" | "cierre">>([
  { id: "seguimiento", label: "Seguimiento" },
  { id: "revision_periodica", label: "Revisión periódica" },
  { id: "post_incidente", label: "Después de un incidente" },
  { id: "cierre", label: "Cierre" },
]);

// ── Evidencias y fuentes ───────────────────────────────────────────────────
export const TIPOS_EVIDENCIA = catalogo<Opcion<"foto" | "video" | "audio" | "documento" | "captura_pantalla" | "plano">>([
  { id: "foto", label: "Foto" },
  { id: "video", label: "Video" },
  { id: "audio", label: "Audio" },
  { id: "documento", label: "Documento" },
  { id: "captura_pantalla", label: "Captura de pantalla" },
  { id: "plano", label: "Plano" },
]);

/** Confiabilidad de la fuente (C-09). */
export const CONFIABILIDAD = catalogo<Opcion<"alta" | "media" | "baja">>([
  { id: "alta", label: "Alto" },
  { id: "media", label: "Medio" },
  { id: "baja", label: "Bajo" },
]);

export const TIPOS_FUENTE = catalogo<Opcion<"oficial" | "academica" | "prensa" | "organismo_privado" | "cliente" | "observacion_propia">>([
  { id: "oficial", label: "Oficial" },
  { id: "academica", label: "Académica" },
  { id: "prensa", label: "Prensa" },
  { id: "organismo_privado", label: "Organismo privado" },
  { id: "cliente", label: "Del cliente" },
  { id: "observacion_propia", label: "Observación propia" },
]);

export const ALCANCES_GEO = catalogo<Opcion<"internacional" | "nacional" | "estatal" | "municipal" | "local" | "inmueble">>([
  { id: "internacional", label: "Internacional" },
  { id: "nacional", label: "Nacional" },
  { id: "estatal", label: "Estatal" },
  { id: "municipal", label: "Municipal" },
  { id: "local", label: "Local" },
  { id: "inmueble", label: "Del inmueble" },
]);

// ── Ficha técnica y método ─────────────────────────────────────────────────
export const TECNICAS = catalogo<Opcion<Tecnica>>([
  { id: "recorrido", label: "Recorrido" },
  { id: "revision_documental", label: "Revisión documental" },
  { id: "entrevistas", label: "Entrevistas" },
  { id: "encuesta", label: "Encuesta" },
  { id: "observacion", label: "Observación" },
  { id: "analisis_incidentes", label: "Análisis de incidentes" },
]);

export const CIRCULACION = catalogo<Opcion<Circulacion>>([
  { id: "restringida", label: "Restringida" },
  { id: "interna", label: "Interna" },
  { id: "amplia", label: "Amplia" },
]);

export const METODOS_PERCEPCION = catalogo<Opcion<"en_linea" | "papel" | "entrevista" | "mixto">>([
  { id: "en_linea", label: "En línea" },
  { id: "papel", label: "En papel" },
  { id: "entrevista", label: "Entrevista" },
  { id: "mixto", label: "Mixto" },
]);

export const TIPOS_DIAGNOSTICO = catalogo<Opcion<"diagnostico_inicial" | "rediagnostico" | "seguimiento">>([
  { id: "diagnostico_inicial", label: "Diagnóstico inicial" },
  { id: "rediagnostico", label: "Rediagnóstico" },
  { id: "seguimiento", label: "Seguimiento" },
]);

export const TIPOS_AREA = catalogo<Opcion>([
  { id: "acceso", label: "Acceso" },
  { id: "perimetro", label: "Perímetro" },
  { id: "estacionamiento", label: "Estacionamiento" },
  { id: "oficinas", label: "Oficinas" },
  { id: "produccion", label: "Producción" },
  { id: "almacen", label: "Almacén" },
  { id: "cuarto_maquinas", label: "Cuarto de máquinas" },
  { id: "site_telecom", label: "Telecomunicaciones" },
  { id: "area_critica", label: "Área crítica" },
  { id: "zona_publico", label: "Zona de público" },
  { id: "exterior", label: "Exterior" },
  { id: "otro", label: "Otra" },
]);

export const ORIGENES = catalogo<Opcion<"consultor" | "cliente" | "diagnostico_web" | "ia_propuesta">>([
  { id: "consultor", label: "Consultor" },
  { id: "cliente", label: "Cliente" },
  { id: "diagnostico_web", label: "Diagnóstico del sitio web" },
  { id: "ia_propuesta", label: "Propuesta de IA" },
]);

export const ESTADOS_REVISION = catalogo<Opcion<"propuesta" | "aceptada" | "editada" | "descartada">>([
  { id: "propuesta", label: "Propuesta" },
  { id: "aceptada", label: "Aceptada" },
  { id: "editada", label: "Editada" },
  { id: "descartada", label: "Descartada" },
]);

// ── Flujo de aprobación ────────────────────────────────────────────────────
/** Estados del diagnóstico (C-16) con su color. */
export const ESTADOS_DIAGNOSTICO = catalogo<{ id: EstadoDiagnostico; label: string; color: string }>([
  { id: "borrador", label: "Borrador", color: "#5E646E" },
  { id: "enviado", label: "Enviado", color: "#1D4E89" },
  { id: "en_revision", label: "En revisión", color: "#B7791F" },
  { id: "devuelto", label: "Devuelto", color: "#B42318" },
  { id: "revisado", label: "Revisado", color: "#7B7F42" },
  { id: "validado", label: "Validado", color: "#287A59" },
  { id: "aprobado", label: "Aprobado", color: "#0B1F3A" },
  { id: "cerrado", label: "Cerrado", color: "#344054" },
  { id: "rechazado", label: "Rechazado", color: "#912018" },
]);

export const ACCIONES_FLUJO = catalogo<{ id: AccionFlujo; label: string; pideComentario: boolean; pideDecision: boolean }>([
  { id: "enviar", label: "Enviar a revisión", pideComentario: false, pideDecision: false },
  { id: "tomar_revision", label: "Tomar la revisión", pideComentario: false, pideDecision: false },
  { id: "revisar", label: "Registrar revisión", pideComentario: false, pideDecision: true },
  { id: "devolver", label: "Devolver para corrección", pideComentario: true, pideDecision: false },
  { id: "corregir", label: "Abrir corrección", pideComentario: false, pideDecision: false },
  { id: "validar", label: "Validar", pideComentario: false, pideDecision: false },
  { id: "aprobar", label: "Aprobar", pideComentario: false, pideDecision: false },
  { id: "rechazar", label: "Rechazar", pideComentario: true, pideDecision: false },
  { id: "cerrar", label: "Cerrar diagnóstico", pideComentario: false, pideDecision: false },
  { id: "reabrir", label: "Reabrir como versión nueva", pideComentario: true, pideDecision: false },
]);
/** Largo mínimo del comentario cuando la acción lo pide (CHECK de approval_records). */
export const MINIMO_COMENTARIO = 10;

export const DECISIONES_REVISION = catalogo<Opcion<"favorable" | "con_observaciones">>([
  { id: "favorable", label: "Favorable" },
  { id: "con_observaciones", label: "Con observaciones" },
]);

// ── Percepción y cultura ───────────────────────────────────────────────────
export const OPCIONES_ESCALA_1_5 = catalogo<Opcion<"1" | "2" | "3" | "4" | "5" | "ns" | "na">>([
  { id: "1", label: "Totalmente en desacuerdo" },
  { id: "2", label: "En desacuerdo" },
  { id: "3", label: "Ni de acuerdo ni en desacuerdo" },
  { id: "4", label: "De acuerdo" },
  { id: "5", label: "Totalmente de acuerdo" },
  { id: "ns", label: "No sé" },
  { id: "na", label: "No aplica" },
]);
/** Preguntas inversas: un valor alto es una condición desfavorable. */
export const PREGUNTAS_INVERSAS: readonly string[] = ["PER-02"];
/** No se publican resultados con menos respuestas que esto. */
export const GRUPO_MINIMO = 5;

/** Respuestas de las preguntas sí / no / no se pudo verificar. */
export const RESPUESTAS_SI_NO = catalogo<Opcion<"si" | "no" | "ns">>([
  { id: "si", label: "Sí" },
  { id: "no", label: "No" },
  { id: "ns", label: "No se pudo verificar (por validar)" },
]);

// ── Avisos ─────────────────────────────────────────────────────────────────
export const AVISO_ETICA =
  "El análisis se centra en condiciones, procesos y oportunidades. No perfila personas ni expone datos personales.";
export const AVISO_PESTEL = "El PESTEL da contexto; no sustituye la inspección ni la valoración de riesgos.";
export const AVISO_PERFIL = "Registra lo observado; no conviertas impresiones en hechos.";
export const AVISO_PERCEPCION_RESULTADOS = "No sobreconcluir: es la opinión de quienes respondieron.";
export const AVISO_OBSERVACION = "Sin responsable y fecha, queda como observación.";
export const PREFIJO_SIN_DATOS_PROBABILIDAD =
  "Probabilidad estimada por criterio profesional, sin datos estadísticos suficientes. ";
