// Cálculos de M-DESR sin base de datos: perfil, cuestionario, pendientes de
// envío, fichas de hallazgo, matriz de riesgos y resultados de percepción.
import { fechaCorta as fechaCortaProyectos, hoyMx as hoyMxProyectos } from "@/lib/proyectos";
import {
  EFICACIAS_QUE_RESPALDAN, GIROS, GRUPO_MINIMO, MODULOS_INTEGRALES, PREGUNTAS_INVERSAS, RESPONSABLES,
} from "./catalogos";
import { nivelMaximo, rangoNivel, severidadANivel } from "./escala";
import type {
  Accion, Biblioteca, Diagnostico, DimensionPestel, Escenario, EvaluacionRiesgo, Expediente, FichaHallazgo, FilaMatriz,
  Giro, Hallazgo, InstrumentoPublicado, ModuloIntegral, ModuloOrigen, NivelRiesgo, PerfilIntegral, Pregunta,
  Recomendacion, SeccionInstrumento,
} from "./tipos";

export const hoyMx = (): string => hoyMxProyectos();
export const fechaCorta = (iso?: string | null): string => fechaCortaProyectos(iso);

// ── Giro, módulos e instrumentos ────────────────────────────────────────────
export function giroDeInstrumentos(codes: string[]): Giro | null {
  return GIROS.find((g) => codes.includes(g.instrumento))?.id ?? null;
}

export function modulosDeInstrumentos(codes: string[]): ModuloIntegral[] {
  return MODULOS_INTEGRALES.filter((m) => codes.includes(m.instrumento)).map((m) => m.id);
}

/** Códigos de instrumento en el orden en que se aplican: tronco, módulos y giro. */
export function codigosInstrumentos(giro: Giro | null, modulos: ModuloIntegral[]): string[] {
  const mods = MODULOS_INTEGRALES.filter((m) => modulos.includes(m.id)).map((m) => m.instrumento as string);
  const g = giro ? GIROS.find((x) => x.id === giro)?.instrumento : undefined;
  return ["DIS", ...mods, ...(g ? [g] : [])];
}

/** Instrumentos publicados que corresponden al giro y a los módulos (DIS siempre). */
export function instrumentosPara(giro: Giro | null, modulos: ModuloIntegral[], b: Biblioteca): InstrumentoPublicado[] {
  const codes = codigosInstrumentos(giro, modulos);
  return codes.flatMap((c) => b.instrumentos.filter((i) => i.code === c));
}

/** Orden de presentación de un código de instrumento. */
const ordenInstrumento = (code: string) => {
  const i = ["DIS", "DIS-VUL", "DIS-PP", "DIS-PERC", "DIS-PC"].indexOf(code);
  return i >= 0 ? i : code.startsWith("DIS-G-") ? 10 : 20;
};

const PERFIL_VACIO = (): PerfilIntegral => ({ version: 1, giro: null, modulos: [], ficha: {}, metodo: {}, perfil: {} });

/** Perfil integral del diagnóstico; si no lo tiene (sin el 15), se deduce de los instrumentos. */
export function perfilDe(d: Pick<Diagnostico, "integral_profile">, instrumentos: InstrumentoPublicado[]): PerfilIntegral {
  const codes = instrumentos.map((i) => i.code);
  const p = d.integral_profile && typeof d.integral_profile === "object" ? d.integral_profile : null;
  const base = PERFIL_VACIO();
  if (!p) return { ...base, giro: giroDeInstrumentos(codes), modulos: modulosDeInstrumentos(codes) };
  return {
    ...base,
    ...p,
    version: 1,
    giro: p.giro ?? giroDeInstrumentos(codes),
    modulos: Array.isArray(p.modulos) && p.modulos.length ? p.modulos : modulosDeInstrumentos(codes),
    ficha: { ...(p.ficha ?? {}) },
    metodo: { ...(p.metodo ?? {}) },
    perfil: { ...(p.perfil ?? {}) },
  };
}

/** Módulo de origen de un instrumento. */
export function moduloDeInstrumento(code: string | null | undefined): ModuloOrigen | null {
  if (!code) return null;
  const m = MODULOS_INTEGRALES.find((x) => x.instrumento === code);
  if (m) return m.id;
  return code === "DIS" || code.startsWith("DIS-G-") ? "tronco" : null;
}

/** Módulo de origen de una pregunta (por su instrumento). */
export function moduloDePregunta(exp: Pick<Expediente, "preguntas" | "instrumentos">, questionId: string): ModuloOrigen | null {
  const q = exp.preguntas.find((x) => x.id === questionId);
  const ins = q && exp.instrumentos.find((i) => i.versionId === q.instrument_version_id);
  return moduloDeInstrumento(ins?.code);
}

/** Cuestionario agrupado por instrumento y sección, en orden. */
export function preguntasPorInstrumento(exp: Pick<Expediente, "instrumentos" | "secciones" | "preguntas">): {
  instrumento: InstrumentoPublicado; secciones: { seccion: SeccionInstrumento; preguntas: Pregunta[] }[];
}[] {
  const porOrden = <T extends { sort_order: number; code: string }>(a: T, b: T) => a.sort_order - b.sort_order || a.code.localeCompare(b.code);
  return [...exp.instrumentos]
    .sort((a, b) => ordenInstrumento(a.code) - ordenInstrumento(b.code) || a.code.localeCompare(b.code))
    .map((instrumento) => ({
      instrumento,
      secciones: exp.secciones
        .filter((s) => s.instrument_version_id === instrumento.versionId)
        .sort(porOrden)
        .map((seccion) => ({
          seccion,
          preguntas: exp.preguntas.filter((q) => q.section_id === seccion.id).sort(porOrden),
        })),
    }));
}

// ── Pendientes antes de enviar (igual que mdesr_check_submission) ───────────
const vigente = (evals: EvaluacionRiesgo[], escenario: string, tipo: "inherente" | "residual") =>
  evals.find((e) => e.risk_scenario_id === escenario && e.evaluation_type === tipo && e.is_current) ?? null;

/** Lo que impediría enviar a revisión; vacío si está listo. La base vuelve a revisarlo al enviar. */
export function pendientesEnvio(exp: Expediente): string[] {
  const problemas: string[] = [];
  const contestadas = new Set(exp.respuestas.map((r) => r.question_id));
  const sinContestar = exp.preguntas.filter((q) => !contestadas.has(q.id)).length;
  if (sinContestar) problemas.push(`${sinContestar} ${sinContestar === 1 ? "pregunta sin contestar" : "preguntas sin contestar"}`);

  const conHallazgo = new Set(exp.hallazgos.map((h) => h.question_id).filter(Boolean));
  const criticas = exp.respuestas.filter((r) => {
    const q = exp.preguntas.find((x) => x.id === r.question_id);
    return q?.is_critical && r.answer_value === "no" && !r.not_applicable && !conHallazgo.has(q.id);
  }).length;
  if (criticas) problemas.push(`${criticas} ${criticas === 1 ? "pregunta crítica" : "preguntas críticas"} con "no" sin hallazgo`);

  const sinInherente = exp.escenarios.filter((s) => s.review_status !== "descartada" && !vigente(exp.evaluaciones, s.id, "inherente")).length;
  if (sinInherente) problemas.push(`${sinInherente} ${sinInherente === 1 ? "escenario" : "escenarios"} sin evaluación inherente`);

  const sinRespaldo = exp.evaluaciones.filter((res) => {
    if (res.evaluation_type !== "residual" || !res.is_current) return false;
    const inh = vigente(exp.evaluaciones, res.risk_scenario_id, "inherente");
    if (!inh || res.score >= inh.score) return false;
    return !exp.evalControles.some((ec) => {
      if (ec.risk_evaluation_id !== res.id || !ec.effectiveness_review_id) return false;
      const rev = exp.eficacias.find((x) => x.id === ec.effectiveness_review_id);
      return !!rev && EFICACIAS_QUE_RESPALDAN.includes(rev.rating);
    });
  }).length;
  if (sinRespaldo) problemas.push(`${sinRespaldo} ${sinRespaldo === 1 ? "residual menor" : "residuales menores"} que la inherente sin control eficaz que la respalde`);

  const sinFuente =
    exp.factores.filter((f) => f.has_statistics && f.review_status !== "descartada" && !exp.factorFuentes.some((l) => l.a === f.id)).length
    + exp.amenazas.filter((t) => t.has_statistics && t.review_status !== "descartada" && !exp.amenazaFuentes.some((l) => l.a === t.id)).length;
  if (sinFuente) problemas.push(`${sinFuente} ${sinFuente === 1 ? "factor o amenaza" : "factores o amenazas"} con cifras sin fuente`);

  const propuestas = [exp.respuestas, exp.factores, exp.hallazgos, exp.amenazas, exp.vulnerabilidades, exp.escenarios, exp.controles, exp.recomendaciones]
    .reduce((n, lista) => n + (lista as { review_status: string }[]).filter((x) => x.review_status === "propuesta").length, 0);
  if (propuestas) problemas.push(`${propuestas} ${propuestas === 1 ? "propuesta" : "propuestas"} (de IA o del sitio) sin aceptar ni descartar`);
  return problemas;
}

// ── Ficha de hallazgo ───────────────────────────────────────────────────────
const unir = (partes: (string | null | undefined)[], sep = "; ") =>
  [...new Set(partes.map((p) => (p ?? "").trim()).filter(Boolean))].join(sep);

/** Nivel vigente de un escenario: el de la residual vigente o, si no hay, el de la inherente. */
export function nivelEscenario(evals: EvaluacionRiesgo[], escenarioId: string): NivelRiesgo | null {
  return (vigente(evals, escenarioId, "residual") ?? vigente(evals, escenarioId, "inherente"))?.final_level ?? null;
}

const porPlazo = (a: Pick<Accion, "due_date">, b: Pick<Accion, "due_date">) =>
  (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31");

export function fichaHallazgo(exp: Expediente, findingId: string): FichaHallazgo {
  const h = exp.hallazgos.find((x) => x.id === findingId);
  if (!h) throw new Error(`No existe el hallazgo ${findingId}`);
  const ficha = h.ficha ?? {};
  const escenarios: Escenario[] = exp.escHallazgos
    .filter((l) => l.b === h.id)
    .map((l) => exp.escenarios.find((e) => e.id === l.a))
    .filter((e): e is Escenario => !!e)
    .sort((a, b) => a.code.localeCompare(b.code));
  const amenazas = escenarios.map((e) => exp.amenazas.find((t) => t.id === e.threat_id)).filter(Boolean);

  const archivos = exp.hallazgoEvidencias.filter((l) => l.a === h.id).length;
  const evidencia = unir([ficha.evidencia, archivos ? `${archivos} ${archivos === 1 ? "archivo" : "archivos"} de evidencia` : ""], " · ");

  const dimFactor = (id: string | null | undefined): DimensionPestel | null =>
    (id && exp.factores.find((f) => f.id === id)?.dimension) || null;
  const dimensionPestel =
    amenazas.map((t) => dimFactor(t!.pestel_factor_id)).find(Boolean)
    ?? dimFactor(ficha.pestel_factor_id)
    ?? ficha.dimension_pestel
    ?? null;

  const idsEsc = new Set(escenarios.map((e) => e.id));
  const controles = unir([
    ...exp.escControles.filter((l) => idsEsc.has(l.a)).map((l) => exp.controles.find((c) => c.id === l.b)?.name),
    ficha.controles,
  ]);

  const vulnerabilidad = unir(
    exp.vulnHallazgos.filter((l) => l.b === h.id).map((l) => {
      const v = exp.vulnerabilidades.find((x) => x.id === l.a);
      return v ? `${v.code} ${v.description}` : "";
    }),
  );

  const nivel = nivelMaximo(escenarios.map((e) => nivelEscenario(exp.evaluaciones, e.id))) ?? severidadANivel(h.severity);

  const recs: Recomendacion[] = exp.recHallazgos
    .filter((l) => l.b === h.id)
    .map((l) => exp.recomendaciones.find((r) => r.id === l.a))
    .filter((r): r is Recomendacion => !!r);
  const idsRec = new Set(recs.map((r) => r.id));
  const accion = exp.acciones.filter((a) => idsRec.has(a.recommendation_id) && a.status !== "cancelada").sort(porPlazo)[0] ?? null;
  const recAccion = accion ? recs.find((r) => r.id === accion.recommendation_id) : recs[0];
  const indicadorFormal = exp.indicadores.find((i) => recAccion && i.recommendation_id === recAccion.id);

  return {
    id: h.id,
    codigo: h.code,
    titulo: h.title,
    area: exp.areas.find((a) => a.id === h.area_id)?.name ?? "",
    amenaza: unir(amenazas.map((t) => t!.name), ", ") || (ficha.amenaza ?? ""),
    evidencia,
    dimensionPestel,
    controles,
    vulnerabilidad,
    nivel,
    severidad: h.severity,
    accion: accion?.title ?? recAccion?.title ?? "",
    responsable: accion ? (accion.responsible_name?.trim() || RESPONSABLES.label(accion.responsible_party)) : "",
    plazo: accion?.due_date ?? null,
    indicador: accion?.indicator_note?.trim() || indicadorFormal?.name || "",
    modulo: h.source_module ?? null,
    tipoDato: h.data_kind ?? null,
    escenarios: escenarios.map((e) => e.code),
    modulosRelacionados: Array.isArray(ficha.modulos_relacionados) ? ficha.modulos_relacionados : [],
  };
}

export function fichasHallazgos(exp: Expediente): FichaHallazgo[] {
  return [...exp.hallazgos].sort((a, b) => a.code.localeCompare(b.code)).map((h) => fichaHallazgo(exp, h.id));
}

/** Texto normalizado para comparar títulos (sin acentos, mayúsculas ni signos). */
export const normalizarTexto = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Pares de hallazgos con el mismo título normalizado: conviene integrarlos en un hallazgo conjunto. */
export function posiblesDuplicados(h: Pick<Hallazgo, "id" | "title">[]): [string, string][] {
  const pares: [string, string][] = [];
  for (let i = 0; i < h.length; i++) {
    for (let j = i + 1; j < h.length; j++) {
      const a = normalizarTexto(h[i].title);
      if (a && a === normalizarTexto(h[j].title)) pares.push([h[i].id, h[j].id]);
    }
  }
  return pares;
}

// ── Matriz de riesgos ───────────────────────────────────────────────────────
export function ordenarMatriz<T extends Pick<FilaMatriz, "nivel" | "escenario">>(filas: T[]): T[] {
  return [...filas].sort((a, b) =>
    rangoNivel(b.nivel) - rangoNivel(a.nivel)
    || (a.escenario.priority_rank ?? Number.MAX_SAFE_INTEGER) - (b.escenario.priority_rank ?? Number.MAX_SAFE_INTEGER)
    || a.escenario.code.localeCompare(b.escenario.code));
}

/** Una fila por escenario no descartado, ordenada por nivel, prioridad y código. */
export function matrizRiesgos(exp: Expediente): FilaMatriz[] {
  const filas = exp.escenarios.filter((s) => s.review_status !== "descartada").map((escenario): FilaMatriz => {
    const hallazgos = exp.escHallazgos.filter((l) => l.a === escenario.id)
      .map((l) => exp.hallazgos.find((h) => h.id === l.b)).filter((h): h is Hallazgo => !!h)
      .sort((a, b) => a.code.localeCompare(b.code));
    const controles = exp.escControles.filter((l) => l.a === escenario.id)
      .map((l) => exp.controles.find((c) => c.id === l.b)).filter((c): c is NonNullable<typeof c> => !!c)
      .sort((a, b) => a.code.localeCompare(b.code));
    const inherente = vigente(exp.evaluaciones, escenario.id, "inherente");
    const residual = vigente(exp.evaluaciones, escenario.id, "residual");
    return {
      escenario,
      amenaza: exp.amenazas.find((t) => t.id === escenario.threat_id) ?? null,
      hallazgos,
      controles,
      inherente,
      residual,
      nivel: (residual ?? inherente)?.final_level ?? null,
      modulo: hallazgos.map((h) => h.source_module).find(Boolean) ?? null,
    };
  });
  return ordenarMatriz(filas);
}

// ── Percepción y cultura ────────────────────────────────────────────────────
export type Distribucion = Partial<Record<"1" | "2" | "3" | "4" | "5" | "ns" | "na", number>>;

/**
 * n = respuestas con valor de 1 a 5 (sin "No sé" ni "No aplica"). Con menos de
 * GRUPO_MINIMO no se publica y el promedio queda vacío. inversa: 6 − promedio.
 */
export function resultadoPercepcion(dist: Distribucion, inversa = false): { n: number; promedio: number | null; publicable: boolean } {
  let n = 0;
  let suma = 0;
  for (const v of [1, 2, 3, 4, 5]) {
    const c = Math.max(0, Math.floor(Number(dist?.[String(v) as "1"] ?? 0)) || 0);
    n += c;
    suma += c * v;
  }
  const publicable = n >= GRUPO_MINIMO;
  if (!publicable) return { n, promedio: null, publicable };
  const prom = suma / n;
  return { n, promedio: Math.round((inversa ? 6 - prom : prom) * 100) / 100, publicable };
}

/** Distribución guardada en responses.answer_options = { dist }. */
export const distribucionDe = (answerOptions: unknown): Distribucion => {
  const d = (answerOptions as { dist?: Distribucion } | null)?.dist;
  return d && typeof d === "object" ? d : {};
};

/** Promedio por dimensión (sección de DIS-PERC); PER-02 se invierte. n = la menor de la dimensión. */
export function resumenPercepcion(exp: Pick<Expediente, "instrumentos" | "secciones" | "preguntas" | "respuestas">): {
  dimension: string; promedio: number | null; n: number;
}[] {
  const perc = exp.instrumentos.find((i) => i.code === "DIS-PERC");
  if (!perc) return [];
  return exp.secciones
    .filter((s) => s.instrument_version_id === perc.versionId)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((s) => {
      const resultados = exp.preguntas
        .filter((q) => q.section_id === s.id && q.answer_type === "escala_1_5")
        .map((q) => {
          const r = exp.respuestas.find((x) => x.question_id === q.id && !x.not_applicable);
          return r ? resultadoPercepcion(distribucionDe(r.answer_options), PREGUNTAS_INVERSAS.includes(q.code)) : null;
        })
        .filter((r): r is NonNullable<typeof r> => !!r);
      const publicables = resultados.filter((r) => r.publicable && r.promedio != null);
      // n acompaña al promedio publicado: se toma solo de las preguntas que entran en él
      // (si no, un promedio podría aparecer junto a una n menor que el grupo mínimo).
      const base = publicables.length ? publicables : resultados;
      const n = base.length ? Math.min(...base.map((r) => r.n)) : 0;
      const promedio = publicables.length
        ? Math.round((publicables.reduce((a, r) => a + (r.promedio as number), 0) / publicables.length) * 100) / 100
        : null;
      return { dimension: s.title, promedio, n };
    })
    .filter((d) => d.n > 0 || d.promedio != null);
}

// ── Plan de mejora ──────────────────────────────────────────────────────────
export type GrupoPlazo = "inmediatas" | "corto" | "seguimiento";
export const grupoPlazo = (term: Recomendacion["term"] | null | undefined): GrupoPlazo =>
  term === "inmediato" ? "inmediatas" : term === "corto" ? "corto" : "seguimiento";
export const ETIQUETA_GRUPO_PLAZO: Record<GrupoPlazo, string> = {
  inmediatas: "Inmediatas",
  corto: "Corto plazo",
  seguimiento: "Seguimiento",
};

/** Tiene fecha, ya pasó y sigue pendiente o en proceso. */
export const accionVencida = (a: Pick<Accion, "due_date" | "status">, hoy: string = hoyMx()): boolean =>
  !!a.due_date && (a.status === "pendiente" || a.status === "en_proceso") && a.due_date < hoy;

/** Sin responsable o sin fecha, la acción queda como observación. */
export const esObservacion = (a: Pick<Accion, "responsible_name" | "due_date">): boolean =>
  !a.responsible_name?.trim() || !a.due_date;
