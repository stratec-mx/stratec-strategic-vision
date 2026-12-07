// Del expediente de un diagnóstico del panel (M-DESR) al documento
// "Diagnóstico Integral de Seguridad" del módulo Documentos. Solo transforma
// datos: no lee ni escribe en la base.
import {
  AVISO_PERCEPCION_RESULTADOS, AVISO_PRIVACIDAD_PERCEPCION, EFECTOS_PESTEL, ESTRATEGIAS, FENOMENOS, METODOS_PERCEPCION,
  PREFIJO_SIN_DATOS_PROBABILIDAD, RESPONSABLES, TECNICAS, TIPOS_EVIDENCIA_AMENAZA, fichasHallazgos, grupoPlazo, matrizRiesgos, perfilDe,
  resumenPercepcion, type Expediente, type Hallazgo, type NivelRiesgo, type PerfilIntegral,
} from "@/lib/mdesr";
import { CLAVES_OMISION, OMISIONES, lineasNoRevisado } from "@/lib/mdesr/omisiones";
import {
  DIAGNOSTICO_INTEGRAL_ID, findTemplate, normalizeIntegral,
  type Action, type DocumentData, type Finding, type IntegralData, type PestelRow, type Risk, type Severity,
} from "@/lib/documentTemplates";

const NIVEL_A_SEVERIDAD: Record<NivelRiesgo, Severity> = { bajo: "baja", medio: "media", alto: "alta", critico: "critica" };
const ORDEN_GRUPO = { inmediatas: 0, corto: 1, seguimiento: 2 } as const;

const unir = (partes: (string | null | undefined)[], sep = ", ") =>
  [...new Set(partes.map((p) => (p ?? "").trim()).filter(Boolean))].join(sep);

/** "Título. Descripción" sin repetir el título si la descripción ya lo trae. */
const condicion = (h: Pick<Hallazgo, "title" | "description">) => {
  const t = h.title.trim();
  const d = h.description.trim();
  if (!t) return d;
  if (!d || d.toLowerCase().startsWith(t.toLowerCase())) return d || t;
  return `${t}${/[.:;!?]$/.test(t) ? "" : "."} ${d}`;
};

function hallazgos(exp: Expediente): Finding[] {
  return fichasHallazgos(exp).map((f) => {
    const h = exp.hallazgos.find((x) => x.id === f.id)!;
    return {
      id: f.id,
      code: f.codigo,
      area: f.area,
      description: condicion(h),
      severity: h.severity ?? (f.nivel ? NIVEL_A_SEVERIDAD[f.nivel] : "media"),
      threat: f.amenaza,
      evidence: f.evidencia,
      pestelDimension: f.dimensionPestel ?? "",
      controls: f.controles,
      gap: h.ficha?.brecha ?? "",
      vulnerability: f.vulnerabilidad,
      level: f.nivel ?? "",
      action: f.accion,
      responsible: f.responsable,
      dueDate: f.plazo ?? "",
      indicator: f.indicador,
      module: f.modulo ?? "",
      dataKind: f.tipoDato ?? "",
    };
  });
}

function riesgos(exp: Expediente): Risk[] {
  return matrizRiesgos(exp).map((fila) => {
    const e = fila.escenario;
    const tratamientos = exp.tratamientos
      .filter((t) => t.risk_scenario_id === e.id && t.review_status !== "descartada")
      .map((t) => `${ESTRATEGIAS.label(t.strategy)}: ${t.description}`);
    return {
      id: e.id,
      name: e.title,
      scenario: e.title,
      cause: e.cause?.trim() || fila.amenaza?.name || "",
      consequence: e.consequence,
      // Sin valoración inherente queda en 0: el documento lo marca como "sin valorar".
      probability: fila.inherente?.probability ?? 0,
      impact: fila.inherente?.impact ?? 0,
      controls: unir(fila.controles.map((c) => c.name)),
      treatment: tratamientos.join("; "),
      findingCode: unir(fila.hallazgos.map((h) => h.code)),
      module: fila.modulo ?? "",
      ...(fila.residual ? { residualProbability: fila.residual.probability, residualImpact: fila.residual.impact } : {}),
      noProbabilityData: !!fila.inherente?.justification?.startsWith(PREFIJO_SIN_DATOS_PROBABILIDAD.trim()),
    };
  });
}

function acciones(exp: Expediente): Action[] {
  const filas = exp.acciones
    .filter((a) => a.status !== "cancelada")
    .map((a) => {
      const rec = exp.recomendaciones.find((r) => r.id === a.recommendation_id) ?? null;
      const indicadorFormal = exp.indicadores.find((i) => rec && i.recommendation_id === rec.id && i.active);
      const nombre = a.responsible_name?.trim() ?? "";
      const accion: Action = {
        id: a.id,
        action: a.title,
        priority: rec?.priority ?? "media",
        term: rec?.term ?? "corto",
        // Sin nombre o puesto, el responsable queda vacío y la acción se imprime como observación.
        responsible: nombre ? `${nombre} (${RESPONSABLES.label(a.responsible_party)})` : "",
        dueDate: a.due_date ?? "",
        resource: a.resource ?? "",
        indicator: a.indicator_note?.trim() || indicadorFormal?.name || "",
        closureEvidence: a.closure_evidence ?? "",
      };
      return accion;
    });
  return filas.sort((x, y) =>
    ORDEN_GRUPO[grupoPlazo(x.term)] - ORDEN_GRUPO[grupoPlazo(y.term)]
    || (x.dueDate || "9999-12-31").localeCompare(y.dueDate || "9999-12-31"));
}

function pestel(exp: Expediente): PestelRow[] {
  return exp.factores
    .filter((f) => f.review_status !== "descartada")
    .map((f) => {
      const fuentes = exp.factorFuentes
        .filter((l) => l.a === f.id)
        .map((l) => exp.fuentes.find((s) => s.id === l.b))
        .filter(Boolean)
        .map((s) => unir([s!.institution, s!.document_title], ", "));
      return {
        id: f.id,
        dimension: f.dimension,
        factor: f.title,
        evidence: unir([f.evidence_note, ...fuentes], "; "),
        effect: unir([EFECTOS_PESTEL.label(f.effect), f.description], ": "),
        uncertainty: f.uncertainty ?? "",
        implication: f.implication ?? "",
      };
    });
}

function fichaIntegral(perfil: PerfilIntegral, exp: Expediente): IntegralData["ficha"] {
  const f = perfil.ficha;
  const d = exp.diagnostico;
  return {
    periodFrom: f.periodo_desde || d.fieldwork_start || undefined,
    periodTo: f.periodo_hasta || d.fieldwork_end || undefined,
    responsible: f.responsable || undefined,
    version: f.version_doc || `Revisión ${d.revision_no}`,
    circulation: f.circulacion ?? "restringida",
    scopeIncluded: f.alcance_incluye || undefined,
    scopeExcluded: f.alcance_excluye || undefined,
  };
}

const lineas = (pares: [string, string | number | null | undefined][]) =>
  pares.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "").map(([k, v]) => `- ${k}: ${v}`).join("\n");

function textoResumen(exp: Expediente, perfil: PerfilIntegral): string {
  return unir([
    exp.diagnostico.summary,
    perfil.resumen?.prioridades ? `Prioridades:\n${perfil.resumen.prioridades}` : "",
    perfil.resumen?.fortalezas ? `Fortalezas:\n${perfil.resumen.fortalezas}` : "",
    perfil.metodo.limitaciones ? `Limitaciones:\n${perfil.metodo.limitaciones}` : "",
  ], "\n\n");
}

/**
 * Alcance y método con lo capturado en la ficha del panel (áreas, técnicas,
 * fuentes y limitaciones) y lo que no se revisó (pasos o partes omitidos, con
 * su motivo). Conserva los párrafos fijos del texto base (proceso, escala y
 * aviso del PESTEL); la lista genérica de técnicas se cambia por las que de
 * verdad se aplicaron. Vacío si el panel no tiene datos del método ni omisiones.
 */
function textoMetodo(perfil: PerfilIntegral, base: string): string {
  const m = perfil.metodo;
  const tecnicas = (m.tecnicas ?? []).map((t) => TECNICAS.label(t));
  const propio = unir([
    lineas([
      ["Áreas revisadas", m.areas_revisadas],
      ["Técnicas aplicadas", tecnicas.join(", ")],
      ["Fuentes", m.fuentes],
      ["Limitaciones", m.limitaciones],
    ]),
    lineasNoRevisado(perfil).map((l) => `- ${l}`).join("\n"),
  ], "\n");
  if (!propio) return "";
  const parrafos = base.split(/\n{2,}/).filter((p) => !(tecnicas.length && p.startsWith("Técnicas de levantamiento")));
  return unir([parrafos[0], propio, ...parrafos.slice(1)], "\n\n");
}

const ETIQUETAS_OMISION = new Set(CLAVES_OMISION.map((c) => OMISIONES[c].informe));

/** Quita las líneas «- No se revisó: X. Motivo: ...» que ya no corresponden a una omisión vigente. */
export function quitarNoRevisadoViejo(texto: string, vigentes: string[]): string {
  const quedan = new Set(vigentes);
  const lineas = texto.split("\n");
  const filtradas = lineas.filter((l) => {
    const m = /^- (No se revisó: (.+?)\. Motivo: .*)$/.exec(l.trim());
    return !m || !ETIQUETAS_OMISION.has(m[2]) || quedan.has(m[1]);
  });
  if (filtradas.length === lineas.length) return texto;
  return filtradas.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function textoPerfil(exp: Expediente, perfil: PerfilIntegral): string {
  const p = perfil.perfil;
  return unir([
    exp.objeto?.description,
    lineas([
      ["Horarios", p.horarios ?? exp.objeto?.operating_hours],
      ["Aforo", p.aforo],
      ["Turnos", p.turnos],
      ["Accesos", p.accesos],
      ["Población usuaria", p.poblacion],
      ["Áreas críticas", p.areas_criticas],
    ]),
    p.entorno ? `Entorno observado: ${p.entorno}` : "",
  ], "\n\n");
}

function textoPercepcion(exp: Expediente, perfil: PerfilIntegral): string {
  const dims = resumenPercepcion(exp);
  const m = perfil.percepcion;
  if (!dims.length && !m) return "";
  const tasa = m?.invitados && m.respuestas != null ? `${Math.round((m.respuestas / m.invitados) * 100)} %` : null;
  const ficha = lineas([
    ["Personas invitadas", m?.invitados],
    ["Respuestas", m?.respuestas],
    ["Tasa de respuesta", tasa],
    ["Método", m?.metodo ? METODOS_PERCEPCION.label(m.metodo) : null],
    ["Periodo", unir([m?.desde, m?.hasta], " a ")],
  ]);
  const resultados = dims
    .map((d) => `- ${d.dimension}: ${d.promedio != null ? `promedio ${d.promedio.toFixed(2)} de 5 (n = ${d.n})` : "sin resultado publicable (menos de 5 respuestas)"}`)
    .join("\n");
  return unir([ficha, resultados, m?.notas, AVISO_PRIVACIDAD_PERCEPCION, AVISO_PERCEPCION_RESULTADOS], "\n\n");
}

function textoAmenazas(exp: Expediente): string {
  const amenazas = exp.amenazas.filter((t) => t.review_status !== "descartada");
  if (!amenazas.length) return "";
  return amenazas
    .map((t) => {
      const tipo = t.evidence_kind ? TIPOS_EVIDENCIA_AMENAZA.label(t.evidence_kind) : "Tipo de dato sin registrar";
      const escenarios = exp.escenarios.filter((e) => e.threat_id === t.id && e.review_status !== "descartada").map((e) => `${e.code} ${e.title}`);
      return `- ${t.name} (${FENOMENOS.label(t.phenomenon)}) · ${tipo}${escenarios.length ? `. Escenarios: ${escenarios.join("; ")}` : ""}`;
    })
    .join("\n");
}

const ubicacion = (exp: Expediente) => (exp.sede ? unir([exp.sede.name, exp.sede.municipality, exp.sede.state]) : "");

/**
 * Arma el documento con los datos del diagnóstico. Reemplaza hallazgos, riesgos,
 * acciones y el PESTEL; pone giro, módulos y ficha; y solo llena las secciones
 * de texto que estén vacías (o con el texto base de la plantilla).
 */
export function documentoDesdeExpediente(exp: Expediente, actual: DocumentData): DocumentData {
  const perfil = perfilDe(exp.diagnostico, exp.instrumentos);
  const plantilla = findTemplate(DIAGNOSTICO_INTEGRAL_ID);
  const textoBase = (k: string) => {
    const b = plantilla?.blocks.find((x) => x.type === "text" && x.key === k);
    return b && b.type === "text" ? (b.defaultText ?? "") : "";
  };
  const sections = { ...actual.sections };
  const llenar = (k: string, valor: string) => {
    const hoy = (sections[k] ?? "").trim();
    if (valor.trim() && (!hoy || hoy === textoBase(k).trim())) sections[k] = valor;
  };
  llenar("resumen", textoResumen(exp, perfil));
  // Las partes que se reactivaron (o cuyo motivo cambió) dejan de decir «No se revisó».
  if (sections.alcance_metodo) sections.alcance_metodo = quitarNoRevisadoViejo(sections.alcance_metodo, lineasNoRevisado(perfil));
  llenar("alcance_metodo", textoMetodo(perfil, textoBase("alcance_metodo")));
  // Si el apartado ya tenía texto propio, se le agregan las omisiones que falten:
  // el cliente siempre ve qué no se revisó y por qué.
  const faltan = lineasNoRevisado(perfil).filter((l) => !(sections.alcance_metodo ?? "").includes(l));
  if (faltan.length) sections.alcance_metodo = unir([sections.alcance_metodo, faltan.map((l) => `- ${l}`).join("\n")], "\n\n");
  llenar("perfil", textoPerfil(exp, perfil));
  llenar("percepcion", textoPercepcion(exp, perfil));
  llenar("amenazas", textoAmenazas(exp));

  const previo = normalizeIntegral(actual.integral);
  return {
    ...actual,
    meta: {
      ...actual.meta,
      visitDate: exp.diagnostico.fieldwork_start ?? actual.meta.visitDate,
      location: ubicacion(exp) || actual.meta.location,
    },
    sections,
    findings: hallazgos(exp),
    risks: riesgos(exp),
    actions: acciones(exp),
    integral: {
      ...previo,
      giro: perfil.giro ?? "",
      modulos: [...perfil.modulos],
      ficha: { ...previo.ficha, ...Object.fromEntries(Object.entries(fichaIntegral(perfil, exp)).filter(([, v]) => v !== undefined)) },
      pestel: pestel(exp),
      assessmentId: exp.diagnostico.id,
    },
  };
}

/** El documento ya tiene listas capturadas que "Traer del diagnóstico" reemplazaría. */
export const tieneListas = (d: Pick<DocumentData, "findings" | "risks" | "actions" | "integral">) =>
  d.findings.length > 0 || d.risks.length > 0 || d.actions.length > 0 || (d.integral?.pestel.length ?? 0) > 0;

// ── Registro fotográfico ────────────────────────────────────────────────────
import { fichaHallazgo, fechaFoto, fotosHallazgos, type Evidencia } from "@/lib/mdesr";
import type { PhotoItem, PhotoLogEntry } from "@/lib/documentTemplates";

const aFoto = (ev: Evidencia, previas: Map<string, boolean>): PhotoItem => ({
  evidenceId: ev.id,
  date: fechaFoto(ev),
  caption: (ev.description ?? "").trim(),
  include: previas.get(ev.id) ?? true,
});

/**
 * Registro fotográfico del documento: por hallazgo con fotos, las de antes
 * (evidencia del hallazgo) y las de después (cierre de sus acciones). Guarda
 * solo ids y leyendas; conserva qué fotos se habían quitado en el documento.
 */
export function registroFotograficoDesdeExpediente(exp: Expediente, previo: PhotoLogEntry[] = []): PhotoLogEntry[] {
  const previas = new Map(previo.flatMap((e) => [...e.before, ...e.after]).map((p) => [p.evidenceId, p.include]));
  return fotosHallazgos(exp)
    .filter((f) => f.antes.length > 0 || f.despues.length > 0)
    .map((f) => {
      const h = exp.hallazgos.find((x) => x.id === f.findingId)!;
      const ficha = fichaHallazgo(exp, h.id);
      return {
        findingId: h.id,
        code: h.code,
        title: h.title,
        severity: h.severity ?? (ficha.nivel ? NIVEL_A_SEVERIDAD[ficha.nivel] : "media"),
        before: f.antes.map((ev) => aFoto(ev, previas)),
        after: f.despues.map((ev) => aFoto(ev, previas)),
      };
    });
}

/** documentoDesdeExpediente más el registro fotográfico. */
export function documentoConRegistroFotografico(exp: Expediente, actual: DocumentData): DocumentData {
  return { ...documentoDesdeExpediente(exp, actual), photoLog: registroFotograficoDesdeExpediente(exp, actual.photoLog ?? []) };
}
