import { describe, expect, it } from "vitest";
import {
  BANDAS_PREDETERMINADAS, PREFIJO_SIN_DATOS_PROBABILIDAD, nivelDe,
  type Diagnostico, type Expediente,
} from "@/lib/mdesr";
import {
  DIAGNOSTICO_INTEGRAL_ID, DOCUMENT_TEMPLATES, bloqueVisible, emptyDocumentData, findTemplate, normalizeDocumentData,
  numerarApartados, type Block, type DocumentData,
} from "@/lib/documentTemplates";
import { accionEsObservacion, apartadosImpresos, grupoDeAccion } from "@/lib/documentPdf";
import { documentoDesdeExpediente, tieneListas } from "./diagnosticoIntegralDoc";

// ── Expediente simulado ─────────────────────────────────────────────────────
const diag = (x: Partial<Diagnostico> = {}): Diagnostico => ({
  id: "a1", project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D01", kind: "diagnostico_inicial",
  previous_assessment_id: null, methodology_version_id: "met", risk_scale_version_id: "esc", status: "borrador", revision_no: 1,
  revision_started_at: "2026-12-01", fieldwork_start: "2026-12-02", fieldwork_end: "2026-12-03", summary: "Resumen del diagnóstico.",
  overall_level: null, validation_basis: null, approval_basis: null, closed_at: null, created_by: null, created_at: "2026-12-01",
  updated_at: "2026-12-01",
  integral_profile: {
    version: 1, giro: "restaurante_hotel", modulos: ["vulnerabilidades_controles", "proteccion_civil"],
    ficha: { responsable: "Consultor asignado", circulacion: "interna", alcance_incluye: "Cocina y comedor" },
    metodo: {}, perfil: { horarios: "8:00 a 23:00", aforo: "120 personas" },
  },
  ...x,
});

const base = { origin: "consultor" as const, review_status: "aceptada" as const };
const evaluacion = (id: string, esc: string, tipo: "inherente" | "residual", p: number, i: number, justification = "x".repeat(30)) => ({
  id, risk_scenario_id: esc, assessment_id: "a1", assessment_revision_no: 1, evaluation_type: tipo, probability: p, impact: i,
  score: p * i, calculated_level: nivelDe(p * i), affects_life: false, requires_evacuation: false, structural_integrity: false,
  legal_compliance: false, final_level: nivelDe(p * i), escalation_applied: [], justification, supersedes_id: null,
  is_current: true, evaluated_by: "u", evaluated_at: "2026-12-01",
});

function expediente(): Expediente {
  return {
    diagnostico: diag(), proyecto: null, objeto: null,
    sede: { id: "s1", study_object_id: "o1", name: "Sucursal Centro", municipality: "Cuernavaca", state: "Morelos", is_primary: true },
    sedes: [], areas: [{ id: "ar1", site_id: "s1", name: "Cocina", area_type: "servicio", criticality: null }],
    instrumentos: [], secciones: [], preguntas: [], respuestas: [],
    factores: [{ id: "f1", assessment_id: "a1", dimension: "social", title: "Afluencia nocturna", description: "Más visitantes de noche",
      effect: "amenaza", relevance: 3, time_horizon: null, trend: null, has_statistics: true, evidence_note: "Observación del recorrido",
      uncertainty: "media", implication: "Reforzar el cierre", ...base }],
    fuentes: [{ id: "src1", project_id: "p1", institution: "Institución pública", document_title: "Informe anual", url: null,
      publication_date: null, period_covered: null, consulted_at: "2026-12-01", geographic_scope: "municipal", reliability: "alta",
      source_type: "oficial", notes: null }],
    factorFuentes: [{ a: "f1", b: "src1" }],
    amenazas: [{ id: "t1", assessment_id: "a1", threat_catalog_id: null, name: "Conato de incendio en cocina", phenomenon: "quimico_tecnologico",
      description: null, is_intentional: false, pestel_factor_id: "f1", has_statistics: false, evidence_kind: "incidente_registrado", ...base }],
    amenazaFuentes: [],
    hallazgos: [{ id: "h1", assessment_id: "a1", code: "H-01", title: "Extintor sin revisión", description: "Sin etiqueta vigente",
      finding_type: "incumplimiento", severity: null, area_id: "ar1", asset_id: null, question_id: null, criterion_id: null,
      observed_at: null, source_module: "proteccion_civil", data_kind: "dato",
      ficha: { evidencia: "Foto del recorrido", brecha: "Falta la revisión anual" }, ...base }],
    vulnerabilidades: [], vulnHallazgos: [], evidencias: [], hallazgoEvidencias: [],
    controles: [{ id: "c1", assessment_id: "a1", code: "C-01", name: "Extintor en cocina", description: null, control_nature: "correctivo",
      control_line: "fisico", status: "existente", area_id: null, asset_id: null, ...base }],
    eficacias: [],
    escenarios: [
      { id: "e1", assessment_id: "a1", code: "ESC-01", title: "Conato de incendio en cocina", threat_id: "t1", cause: null, description: null,
        consequence: "Lesiones y daños", area_id: null, priority_rank: 1, ...base },
      { id: "e2", assessment_id: "a1", code: "ESC-02", title: "Fuga de gas", threat_id: "t1", cause: "Conexión dañada", description: null,
        consequence: "Evacuación", area_id: null, priority_rank: 2, ...base },
    ],
    escHallazgos: [{ a: "e1", b: "h1" }], escVulns: [], escControles: [{ a: "e1", b: "c1" }],
    evaluaciones: [
      evaluacion("i1", "e1", "inherente", 4, 4),
      evaluacion("r1", "e1", "residual", 2, 3),
      evaluacion("i2", "e2", "inherente", 2, 2, `${PREFIJO_SIN_DATOS_PROBABILIDAD}Sin registros de fugas.`),
    ],
    evalControles: [],
    tratamientos: [{ id: "tr1", risk_scenario_id: "e1", strategy: "reducir_probabilidad", description: "Revisión de extintores",
      justification: null, target_level: "bajo", owner_party: "cliente", ...base }],
    recomendaciones: [
      { id: "rec1", assessment_id: "a1", code: "REC-01", title: "Revisar extintores", description: "d", solution_line: "fisico",
        priority: "alta", term: "inmediato", service_code: null, ...base },
      { id: "rec2", assessment_id: "a1", code: "REC-02", title: "Capacitar brigada", description: "d", solution_line: "capacitacion",
        priority: "media", term: "mediano", service_code: null, ...base },
    ],
    tratRecs: [], recHallazgos: [{ a: "rec1", b: "h1" }],
    acciones: [
      { id: "ac2", project_id: "p1", recommendation_id: "rec2", treatment_id: null, title: "Curso de brigada", description: null,
        responsible_party: "cliente", responsible_name: null, due_date: null, status: "pendiente", progress_pct: 0, completed_at: null,
        verification_note: null, created_at: "", updated_at: "" },
      { id: "ac1", project_id: "p1", recommendation_id: "rec1", treatment_id: null, title: "Recargar extintores", description: null,
        responsible_party: "cliente", responsible_name: "Gerencia", due_date: "2026-12-20", status: "en_proceso", progress_pct: 50,
        completed_at: null, verification_note: null, created_at: "", updated_at: "", resource: "Proveedor de extintores",
        indicator_note: "Extintores con etiqueta vigente", closure_evidence: "Foto de la etiqueta" },
      { id: "ac3", project_id: "p1", recommendation_id: "rec1", treatment_id: null, title: "Cancelada", description: null,
        responsible_party: "cliente", responsible_name: "X", due_date: "2026-12-10", status: "cancelada", progress_pct: 0, completed_at: null,
        verification_note: null, created_at: "", updated_at: "" },
    ],
    accionEvidencias: [], indicadores: [], mediciones: [], seguimientos: [], aprobaciones: [], comentarios: [], visitas: [],
    extras: { columnas: true },
  };
}

const plantilla = () => findTemplate(DIAGNOSTICO_INTEGRAL_ID)!;
const documentoVacio = (): DocumentData => emptyDocumentData(plantilla());

// ── Plantilla ───────────────────────────────────────────────────────────────
describe("plantilla Diagnóstico Integral de Seguridad", () => {
  it("existe con su folio, servicio y los 12 apartados en orden", () => {
    const t = plantilla();
    expect(t).toMatchObject({ serviceCode: "STR-01", folioPrefix: "DINT", name: "Diagnóstico Integral de Seguridad" });
    expect(t.blocks[0].type).toBe("ficha_integral");
    const numerados = t.blocks.map((b) => ("title" in b ? b.title : "")).filter((x) => /^\d+\./.test(x));
    expect(numerados.map((x) => Number(x.split(".")[0]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it("el documento vacío trae los datos integrales y los textos base", () => {
    const d = documentoVacio();
    expect(d.integral).toEqual({ giro: "", modulos: [], ficha: {}, pestel: [] });
    expect(d.sections.proteccion_civil).toMatch(/Estado de Morelos/);
    expect(d.sections.proteccion_civil).toMatch(/NOM-002-STPS-2010/);
    expect(d.sections.criminologico).toMatch(/No perfila personas/);
  });

  it("las plantillas sin ficha integral no agregan datos integrales", () => {
    const otra = DOCUMENT_TEMPLATES.find((t) => t.id === "analisis-riesgo")!;
    expect(emptyDocumentData(otra).integral).toBeUndefined();
    expect(normalizeDocumentData(otra, {}).integral).toBeUndefined();
  });

  it("normaliza datos integrales guardados con valores inválidos", () => {
    const d = normalizeDocumentData(plantilla(), {
      integral: { giro: "otro", modulos: ["proteccion_civil", "nada"], pestel: [{ id: "x", dimension: "legal", factor: "F" }, { dimension: "zzz" }] },
    });
    expect(d.integral?.giro).toBe("");
    expect(d.integral?.modulos).toEqual(["proteccion_civil"]);
    expect(d.integral?.pestel).toHaveLength(1);
    expect(d.integral?.pestel[0]).toMatchObject({ factor: "F", evidence: "", uncertainty: "" });
  });

  it("bloqueVisible muestra los apartados de módulo solo si el módulo está elegido", () => {
    const pc = plantilla().blocks.find((b) => b.type === "text" && b.key === "proteccion_civil")!;
    const libre: Block = { type: "text", key: "x", title: "X", hint: "" };
    const porGiro: Block = { type: "text", key: "y", title: "Y", hint: "", giros: ["bodega_almacen"] };
    const d = documentoVacio();
    expect(bloqueVisible(libre, d)).toBe(true);
    expect(bloqueVisible(pc, d)).toBe(false);
    expect(bloqueVisible(pc, { integral: { ...d.integral!, modulos: ["proteccion_civil"] } })).toBe(true);
    expect(bloqueVisible(porGiro, { integral: { ...d.integral!, giro: "bodega_almacen" } })).toBe(true);
  });

  it("renumera sin huecos cuando se ocultan módulos", () => {
    const d = documentoVacio();
    const visibles = plantilla().blocks.filter((b) => bloqueVisible(b, d));
    const nums = numerarApartados(visibles).filter((n) => n.numero !== null);
    expect(nums.map((n) => n.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(nums.map((n) => n.titulo)).toContain("Valoración y priorización");
    expect(nums.map((n) => n.titulo)).not.toContain("Protección Civil");
  });

  it("el PDF omite los apartados de módulos no elegidos", () => {
    const d = documentoVacio();
    const sinPc = apartadosImpresos(plantilla(), d).map((a) => a.titulo);
    expect(sinPc).not.toContain("Protección Civil");
    const conPc = apartadosImpresos(plantilla(), { ...d, integral: { ...d.integral!, modulos: ["proteccion_civil"] } }).map((a) => a.titulo);
    expect(conPc).toContain("Protección Civil");
  });

  it("una acción sin responsable o sin fecha es observación, y se agrupa por plazo", () => {
    expect(accionEsObservacion({ responsible: "", dueDate: "2026-12-01" })).toBe(true);
    expect(accionEsObservacion({ responsible: "Gerencia", dueDate: "" })).toBe(true);
    expect(accionEsObservacion({ responsible: "Gerencia", dueDate: "2026-12-01" })).toBe(false);
    expect(grupoDeAccion({ term: "inmediato" })).toBe("inmediatas");
    expect(grupoDeAccion({ term: "corto" })).toBe("corto");
    expect(grupoDeAccion({ term: "largo" })).toBe("seguimiento");
  });
});

describe("opinión técnica de seguridad (antes dictamen)", () => {
  it("conserva el id y el alias, con nombre y folio nuevos", () => {
    const t = findTemplate("dictamen-seguridad")!;
    expect(t.name).toBe("Opinión técnica de seguridad");
    expect(t.folioPrefix).toBe("OTS");
    expect(findTemplate("determinacion-seguridad")?.id).toBe("dictamen-seguridad");
    expect(t.blocks.some((b) => "title" in b && b.title === "Objeto de la opinión técnica")).toBe(true);
  });
});

describe("textos prohibidos", () => {
  const PROHIBIDOS = [/dictamen/i, /certifica/i, /registrada ante/i, /ley general/i];
  const textos = (id: string) => {
    const t = findTemplate(id)!;
    const d = emptyDocumentData(t);
    return [t.name, t.description, ...t.blocks.flatMap((b) => ["title" in b ? b.title : "", "hint" in b ? b.hint : ""]), ...Object.values(d.sections)].join("\n");
  };
  it.each([DIAGNOSTICO_INTEGRAL_ID, "dictamen-seguridad"])("la plantilla %s no los usa", (id) => {
    const todo = textos(id);
    for (const p of PROHIBIDOS) expect(todo).not.toMatch(p);
  });
});

// ── Del expediente al documento ─────────────────────────────────────────────
describe("documentoDesdeExpediente", () => {
  it("llena ficha, giro, módulos, sede y fecha de visita", () => {
    const d = documentoDesdeExpediente(expediente(), documentoVacio());
    expect(d.integral).toMatchObject({
      giro: "restaurante_hotel",
      modulos: ["vulnerabilidades_controles", "proteccion_civil"],
      assessmentId: "a1",
      ficha: { responsible: "Consultor asignado", circulation: "interna", scopeIncluded: "Cocina y comedor", periodFrom: "2026-12-02", periodTo: "2026-12-03", version: "Revisión 1" },
    });
    expect(d.meta.visitDate).toBe("2026-12-02");
    expect(d.meta.location).toBe("Sucursal Centro, Cuernavaca, Morelos");
  });

  it("arma la ficha ampliada de los hallazgos", () => {
    const [h] = documentoDesdeExpediente(expediente(), documentoVacio()).findings;
    expect(h).toMatchObject({
      code: "H-01", area: "Cocina", evidence: expect.stringContaining("Foto del recorrido"), gap: "Falta la revisión anual",
      module: "proteccion_civil", dataKind: "dato", action: expect.stringContaining("Recargar extintores"),
      responsible: expect.stringContaining("Gerencia"), dueDate: "2026-12-20",
      threat: expect.stringContaining("Conato de incendio"), pestelDimension: "social",
    });
    expect(h.description).toBe("Extintor sin revisión. Sin etiqueta vigente");
    expect(h.level).toBe("medio"); // residual 2 × 3
    expect(h.severity).toBe("media");
  });

  it("pasa la matriz con inherente, residual y la marca sin datos de probabilidad", () => {
    const r = documentoDesdeExpediente(expediente(), documentoVacio()).risks;
    expect(r.map((x) => x.scenario)).toEqual(["Conato de incendio en cocina", "Fuga de gas"]);
    expect(r[0]).toMatchObject({ probability: 4, impact: 4, residualProbability: 2, residualImpact: 3, findingCode: "H-01", controls: "Extintor en cocina" });
    expect(r[0].treatment).toMatch(/Revisión de extintores/);
    expect(r[0].noProbabilityData).toBe(false);
    expect(r[1].noProbabilityData).toBe(true);
    expect(r[1].residualProbability).toBeUndefined();
    expect(r[1].cause).toBe("Conexión dañada");
  });

  it("arma el plan de mejora sin las canceladas, por plazo, y deja como observación lo que no tiene responsable", () => {
    const a = documentoDesdeExpediente(expediente(), documentoVacio()).actions;
    expect(a.map((x) => x.action)).toEqual(["Recargar extintores", "Curso de brigada"]);
    expect(a[0]).toMatchObject({ term: "inmediato", priority: "alta", dueDate: "2026-12-20", resource: "Proveedor de extintores",
      indicator: "Extintores con etiqueta vigente", closureEvidence: "Foto de la etiqueta" });
    expect(accionEsObservacion(a[0])).toBe(false);
    expect(a[1].responsible).toBe("");
    expect(accionEsObservacion(a[1])).toBe(true);
    expect(grupoDeAccion(a[1])).toBe("seguimiento");
  });

  it("pasa el PESTEL con evidencia, fuente, incertidumbre e implicación", () => {
    const [p] = documentoDesdeExpediente(expediente(), documentoVacio()).integral!.pestel;
    expect(p).toMatchObject({ dimension: "social", factor: "Afluencia nocturna", uncertainty: "media", implication: "Reforzar el cierre" });
    expect(p.evidence).toMatch(/Observación del recorrido/);
    expect(p.evidence).toMatch(/Informe anual/);
  });

  it("solo llena las secciones de texto vacías o con el texto base", () => {
    const actual = documentoVacio();
    actual.sections.perfil = "Texto escrito a mano";
    const d = documentoDesdeExpediente(expediente(), actual);
    expect(d.sections.perfil).toBe("Texto escrito a mano");
    expect(d.sections.resumen).toMatch(/Resumen del diagnóstico/);
    expect(d.sections.amenazas).toMatch(/Conato de incendio en cocina/);
    expect(d.sections.amenazas).toMatch(/Incidente registrado/i);
  });

  it("lleva al método las técnicas, fuentes y limitaciones capturadas en el panel", () => {
    const e = expediente();
    e.diagnostico = diag({
      integral_profile: { ...diag().integral_profile!, metodo: { tecnicas: ["recorrido", "entrevistas"], fuentes: "Bitácora del cliente", limitaciones: "Sin acceso a azotea" } },
    });
    const d = documentoDesdeExpediente(e, documentoVacio());
    expect(d.sections.alcance_metodo).toMatch(/Técnicas aplicadas: Recorrido, Entrevistas/);
    expect(d.sections.alcance_metodo).toMatch(/Fuentes: Bitácora del cliente/);
    expect(d.sections.alcance_metodo).not.toMatch(/Técnicas de levantamiento/);
    expect(d.sections.alcance_metodo).toMatch(/ISO 31000/);
    expect(d.sections.resumen).toMatch(/Limitaciones:\nSin acceso a azotea/);
    // Sin datos del método en el panel, se queda el texto base.
    expect(documentoDesdeExpediente(expediente(), documentoVacio()).sections.alcance_metodo).toBe(documentoVacio().sections.alcance_metodo);
  });

  it("dice en el método qué no se revisó y por qué (pasos o partes omitidos)", () => {
    const e = expediente();
    e.diagnostico = diag({
      integral_profile: {
        ...diag().integral_profile!,
        omisiones: {
          tratamiento: { motivo: "Contrato solo de diagnóstico", por: "u1", fecha: "2026-12-05T10:00:00Z" },
          percepcion: { motivo: "Personal insuficiente para una encuesta anónima", por: "u1", fecha: "2026-12-05T10:00:00Z" },
        },
      },
    });
    const d = documentoDesdeExpediente(e, documentoVacio());
    const texto = d.sections.alcance_metodo;
    expect(texto).toMatch(/- No se revisó: Encuesta de percepción y cultura de seguridad\. Motivo: Personal insuficiente para una encuesta anónima\./);
    expect(texto).toMatch(/- No se revisó: Plan de tratamiento de riesgos\. Motivo: Contrato solo de diagnóstico\./);
    // En el orden del trabajo: tratamiento antes que percepción.
    expect(texto.indexOf("Plan de tratamiento")).toBeLessThan(texto.indexOf("Encuesta de percepción"));
    // Conserva los párrafos fijos del texto base y no promete certificaciones ni dictámenes.
    expect(texto).toMatch(/ISO 31000/);
    expect(texto).not.toMatch(/certific|dictamen/i);
    expect(texto).not.toMatch(/—/);
  });

  it("agrega las omisiones aunque el apartado ya tenga texto propio, sin repetirlas", () => {
    const e = expediente();
    e.diagnostico = diag({
      integral_profile: { ...diag().integral_profile!, omisiones: { riesgos: { motivo: "Verificación rápida: solo observaciones", por: null, fecha: "" } } },
    });
    const actual = documentoVacio();
    actual.sections.alcance_metodo = "Texto escrito a mano";
    const una = documentoDesdeExpediente(e, actual);
    expect(una.sections.alcance_metodo).toBe(
      "Texto escrito a mano\n\n- No se revisó: Análisis y valoración de riesgos. Motivo: Verificación rápida: solo observaciones.");
    // Traer de nuevo no duplica la línea.
    expect(documentoDesdeExpediente(e, una).sections.alcance_metodo).toBe(una.sections.alcance_metodo);
  });

  it("al traer de nuevo quita lo que ya no está omitido (reactivado) y conserva el texto propio", () => {
    const e = expediente();
    const omitido = { riesgos: { motivo: "Verificación rápida: solo observaciones", por: null, fecha: "" } };
    e.diagnostico = diag({ integral_profile: { ...diag().integral_profile!, omisiones: omitido } });
    const actual = documentoVacio();
    actual.sections.alcance_metodo = "Texto escrito a mano\n- No se revisó: algo que escribió la persona. Motivo: propio.";
    const una = documentoDesdeExpediente(e, actual);
    expect(una.sections.alcance_metodo).toMatch(/No se revisó: Análisis y valoración de riesgos/);
    // Se reactiva Riesgos y se trae otra vez.
    e.diagnostico = diag({ integral_profile: { ...diag().integral_profile!, omisiones: {} } });
    const dos = documentoDesdeExpediente(e, una);
    expect(dos.sections.alcance_metodo).not.toMatch(/Análisis y valoración de riesgos/);
    expect(dos.sections.alcance_metodo).toBe("Texto escrito a mano\n- No se revisó: algo que escribió la persona. Motivo: propio.");
    // Si cambia el motivo, queda solo la línea nueva.
    e.diagnostico = diag({ integral_profile: { ...diag().integral_profile!, omisiones: { riesgos: { ...omitido.riesgos, motivo: "Otro motivo distinto" } } } });
    const tres = documentoDesdeExpediente(e, una);
    expect(tres.sections.alcance_metodo.match(/Análisis y valoración de riesgos/g)).toHaveLength(1);
    expect(tres.sections.alcance_metodo).toMatch(/Motivo: Otro motivo distinto\./);
  });

  it("tieneListas detecta datos que se reemplazarían", () => {
    const v = documentoVacio();
    expect(tieneListas(v)).toBe(false);
    expect(tieneListas(documentoDesdeExpediente(expediente(), v))).toBe(true);
  });

  it("las bandas del panel coinciden con las del documento", () => {
    expect(BANDAS_PREDETERMINADAS.map((b) => [b.min_score, b.max_score])).toEqual([[1, 4], [5, 9], [10, 15], [16, 25]]);
  });
});
