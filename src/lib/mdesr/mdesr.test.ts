import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { IMPACT_LABEL, PROBABILITY_LABEL, riskLevel } from "@/lib/documentTemplates";
import type { Capability } from "@/lib/capabilities";
import * as catalogos from "./catalogos";
import {
  BANDAS_PREDETERMINADAS, ETIQUETAS_IMPACTO, ETIQUETAS_PROBABILIDAD, GIROS, MENSAJE_FALTA_10, MENSAJE_SIN_EXTRAS, MENSAJE_SIN_PERMISO,
  MODULOS_INTEGRALES, MdesrError, accionVencida, accionesFlujo, codigoDiagnostico, crearDiagnostico, errorMdesr, esObservacion,
  evaluarRiesgo, fichaHallazgo, fichasHallazgos, giroDeInstrumentos, grupoPlazo, guardarAccion, guardarHallazgo, instrumentosPara,
  mapaCalor, matrizRiesgos, modulosDeInstrumentos, motivoCandado, nivelDe, nivelMaximo, pendientesEnvio, perfilDe,
  posiblesDuplicados, preguntasPorInstrumento, puedeCrearDiagnostico, puedePreparar, rangoNivel, resultadoPercepcion,
  resumenPercepcion, rutaModulo, siguienteCodigo, transicion,
  type Biblioteca, type Diagnostico, type EstadoDiagnostico, type Expediente, type ProyectoVisible, type Sesion,
} from "./index";

// ── Ayudas ──────────────────────────────────────────────────────────────────
const sesion = (roles: string[], caps: string[]): Sesion => ({ roles, hasCapability: (c: Capability) => caps.includes(c) });
const TODAS = [
  "mdesr.prepare", "mdesr.review", "mdesr.comment", "mdesr.submit", "mdesr.validate", "mdesr.approve", "mdesr.reject",
  "mdesr.return_for_correction", "mdesr.close", "mdesr.manage_instruments", "mdesr.assign_reviewer",
];
const admin = sesion(["admin"], TODAS);
const analista = sesion(["analyst"], ["mdesr.prepare", "mdesr.comment", "mdesr.submit"]);
const consultor = sesion(["consultant"], ["mdesr.prepare", "mdesr.review", "mdesr.validate", "mdesr.approve", "mdesr.return_for_correction", "mdesr.close"]);
const revisor = sesion(["analyst"], ["mdesr.prepare", "mdesr.review", "mdesr.comment", "mdesr.submit"]);
const st = (status: EstadoDiagnostico) => ({ status });

const biblioteca: Biblioteca = {
  metodologia: { id: "met", label: "M-DESR 1.0" },
  escala: { versionId: "esc", label: "1.0", niveles: [], bandas: BANDAS_PREDETERMINADAS },
  instrumentos: ["DIS", "DIS-VUL", "DIS-PP", "DIS-PERC", "DIS-PC", "DIS-G-COM", "DIS-G-REST", "DIS-G-BOD", "DIS-G-PLAZA", "DIS-G-OFI", "DIS-G-CRIT"]
    .map((code) => ({ instrumentId: `i-${code}`, code, name: code, versionId: `v-${code}`, versionLabel: "1.0" })),
  amenazas: [],
};

const diag = (x: Partial<Diagnostico> = {}): Diagnostico => ({
  id: "a1", project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D01", kind: "diagnostico_inicial",
  previous_assessment_id: null, methodology_version_id: "met", risk_scale_version_id: "esc", status: "borrador", revision_no: 1,
  revision_started_at: "2026-12-01", fieldwork_start: null, fieldwork_end: null, summary: null, overall_level: null,
  validation_basis: null, approval_basis: null, closed_at: null, created_by: null, created_at: "2026-12-01", updated_at: "2026-12-01",
  ...x,
});

function expedienteVacio(): Expediente {
  return {
    diagnostico: diag(), proyecto: null, objeto: null, sede: null, sedes: [], areas: [], instrumentos: [], secciones: [], preguntas: [],
    respuestas: [], factores: [], fuentes: [], factorFuentes: [], amenazas: [], amenazaFuentes: [], hallazgos: [], vulnerabilidades: [],
    vulnHallazgos: [], evidencias: [], hallazgoEvidencias: [], controles: [], eficacias: [], escenarios: [], escHallazgos: [], escVulns: [],
    escControles: [], evaluaciones: [], evalControles: [], tratamientos: [], recomendaciones: [], tratRecs: [], recHallazgos: [],
    acciones: [], accionEvidencias: [], indicadores: [], mediciones: [], seguimientos: [], aprobaciones: [], comentarios: [], visitas: [],
    extras: { columnas: true },
  };
}

const base = { origin: "consultor" as const, review_status: "aceptada" as const };
const evaluacion = (id: string, esc: string, tipo: "inherente" | "residual", p: number, i: number, final = nivelDe(p * i)) => ({
  id, risk_scenario_id: esc, assessment_id: "a1", assessment_revision_no: 1, evaluation_type: tipo, probability: p, impact: i,
  score: p * i, calculated_level: nivelDe(p * i), affects_life: false, requires_evacuation: false, structural_integrity: false,
  legal_compliance: false, final_level: final, escalation_applied: [], justification: "x".repeat(30), supersedes_id: null,
  is_current: true, evaluated_by: "u", evaluated_at: "2026-12-01",
});

/** Expediente simulado: un hallazgo ligado a un escenario con amenaza, control, vulnerabilidad, recomendación y acción. */
function expedienteSimulado(): Expediente {
  const e = expedienteVacio();
  e.areas = [{ id: "ar1", site_id: "s1", name: "Acceso principal", area_type: "acceso", criticality: null }];
  e.factores = [{ id: "f1", assessment_id: "a1", dimension: "social", title: "Afluencia nocturna", description: "d", effect: "amenaza",
    relevance: 3, time_horizon: null, trend: null, has_statistics: false, ...base }];
  e.amenazas = [{ id: "t1", assessment_id: "a1", threat_catalog_id: null, name: "Intrusión fuera del horario", phenomenon: "delictivo",
    description: null, is_intentional: true, pestel_factor_id: "f1", has_statistics: false, ...base }];
  e.hallazgos = [
    { id: "h1", assessment_id: "a1", code: "H-01", title: "Acceso trasero sin control", description: "Puerta sin cerradura",
      finding_type: "vulnerabilidad_observada", severity: "media", area_id: "ar1", asset_id: null, question_id: null, criterion_id: null,
      observed_at: null, source_module: "vulnerabilidades_controles", data_kind: "dato",
      ficha: { evidencia: "Foto del recorrido", controles: "Vigilante en turno nocturno", modulos_relacionados: ["proteccion_civil"] }, ...base },
    { id: "h2", assessment_id: "a1", code: "H-02", title: "Extintor vencido", description: "x", finding_type: "incumplimiento",
      severity: "alta", area_id: null, asset_id: null, question_id: null, criterion_id: null, observed_at: null,
      ficha: { amenaza: "Conato de incendio", dimension_pestel: "legal" }, ...base },
  ];
  e.vulnerabilidades = [{ id: "v1", assessment_id: "a1", code: "V-01", description: "Cerradura dañada", vulnerability_type: "fisica",
    area_id: null, asset_id: null, ...base }];
  e.vulnHallazgos = [{ a: "v1", b: "h1" }];
  e.hallazgoEvidencias = [{ a: "h1", b: "ev1" }, { a: "h1", b: "ev2" }];
  e.controles = [{ id: "c1", assessment_id: "a1", code: "C-01", name: "Cámara en acceso", description: null, control_nature: "detectivo",
    control_line: "tecnologico", status: "existente", area_id: null, asset_id: null, ...base }];
  e.escenarios = [
    { id: "e1", assessment_id: "a1", code: "ESC-01", title: "Intrusión fuera del horario", threat_id: "t1", cause: null, description: null,
      consequence: "Robo", area_id: null, priority_rank: 2, ...base },
    { id: "e2", assessment_id: "a1", code: "ESC-02", title: "Robo hormiga", threat_id: "t1", cause: null, description: null,
      consequence: "Pérdida", area_id: null, priority_rank: 1, ...base },
    { id: "e3", assessment_id: "a1", code: "ESC-03", title: "Sismo", threat_id: "t1", cause: null, description: null,
      consequence: "Daños", area_id: null, priority_rank: null, ...base },
  ];
  e.escHallazgos = [{ a: "e1", b: "h1" }];
  e.escControles = [{ a: "e1", b: "c1" }];
  e.evaluaciones = [
    evaluacion("ev-i1", "e1", "inherente", 4, 4),
    evaluacion("ev-r1", "e1", "residual", 3, 3),
    evaluacion("ev-i2", "e2", "inherente", 2, 2),
  ];
  e.recomendaciones = [{ id: "r1", assessment_id: "a1", code: "REC-01", title: "Instalar cerradura", description: "d",
    solution_line: "fisico", priority: "alta", term: "inmediato", service_code: null, ...base }];
  e.recHallazgos = [{ a: "r1", b: "h1" }];
  const accion = {
    project_id: "p1", recommendation_id: "r1", treatment_id: null, description: null, responsible_party: "cliente" as const,
    status: "pendiente" as const, progress_pct: 0, completed_at: null, verification_note: null, created_at: "", updated_at: "",
  };
  e.acciones = [
    { ...accion, id: "ac2", title: "Acción tardía", responsible_name: "Gerencia", due_date: "2027-03-01" },
    { ...accion, id: "ac1", title: "Cambiar chapa", responsible_name: "Mantenimiento", due_date: "2026-12-20", indicator_note: "Chapa instalada" },
  ];
  e.indicadores = [{ id: "i1", project_id: "p1", code: "IND-01", name: "Accesos controlados", description: null, formula: null, unit: null,
    target_value: null, direction: "mayor_mejor", frequency: "mensual", recommendation_id: "r1", risk_scenario_id: null, active: true }];
  return e;
}

// ── Escala ──────────────────────────────────────────────────────────────────
describe("escala", () => {
  it("nivelDe respeta los bordes 4/5, 9/10 y 15/16", () => {
    expect(nivelDe(1)).toBe("bajo");
    expect(nivelDe(4)).toBe("bajo");
    expect(nivelDe(5)).toBe("medio");
    expect(nivelDe(9)).toBe("medio");
    expect(nivelDe(10)).toBe("alto");
    expect(nivelDe(15)).toBe("alto");
    expect(nivelDe(16)).toBe("critico");
    expect(nivelDe(25)).toBe("critico");
  });

  it("coincide con riskLevel() de los documentos en todos los puntajes", () => {
    for (let s = 1; s <= 25; s++) expect(nivelDe(s)).toBe(riskLevel(s));
  });

  it("usa las bandas que recibe", () => {
    const bandas = BANDAS_PREDETERMINADAS.map((b) => (b.level_code === "medio" ? { ...b, max_score: 11 } : b.level_code === "alto" ? { ...b, min_score: 12 } : b));
    expect(nivelDe(11, bandas)).toBe("medio");
  });

  it("las bandas cubren 1 a 25 sin huecos ni traslapes", () => {
    for (let s = 1; s <= 25; s++) {
      expect(BANDAS_PREDETERMINADAS.filter((b) => s >= b.min_score && s <= b.max_score)).toHaveLength(1);
    }
  });

  it("las etiquetas de probabilidad e impacto son las de documentTemplates", () => {
    expect(ETIQUETAS_PROBABILIDAD).toEqual(PROBABILITY_LABEL);
    expect(ETIQUETAS_IMPACTO).toEqual(IMPACT_LABEL);
  });

  it("mapaCalor cuenta por celda con impacto 5 arriba y probabilidad 1 a la izquierda", () => {
    const m = mapaCalor([{ probability: 1, impact: 5 }, { probability: 5, impact: 1 }, { probability: 5, impact: 1 }, { probability: 3, impact: 3 }]);
    expect(m).toHaveLength(5);
    expect(m[0][0]).toBe(1);
    expect(m[4][4]).toBe(2);
    expect(m[2][2]).toBe(1);
    expect(m.flat().reduce((a, b) => a + b, 0)).toBe(4);
  });

  it("nivelMaximo y rangoNivel", () => {
    expect(nivelMaximo([null, "medio", "critico", "bajo"])).toBe("critico");
    expect(nivelMaximo([null])).toBeNull();
    expect(rangoNivel(null)).toBe(0);
    expect(rangoNivel("alto")).toBe(3);
  });
});

// ── Códigos ─────────────────────────────────────────────────────────────────
describe("códigos", () => {
  it("siguienteCodigo toma el mayor y rellena con ceros", () => {
    expect(siguienteCodigo("H", ["H-01", "H-07", "X-99", "H-x"])).toBe("H-08");
    expect(siguienteCodigo("ESC", [])).toBe("ESC-01");
    expect(siguienteCodigo("REC", ["REC-9"], 3)).toBe("REC-010");
  });

  it("codigoDiagnostico usa el folio del proyecto", () => {
    expect(codigoDiagnostico("PRY-2026-001", [])).toBe("PRY-2026-001-D01");
    expect(codigoDiagnostico("PRY-2026-001", ["PRY-2026-001-D01", "PRY-2026-001-D03", "PRY-2026-002-D09"])).toBe("PRY-2026-001-D04");
  });
});

// ── Permisos ────────────────────────────────────────────────────────────────
describe("permisos", () => {
  it("accionesFlujo en borrador: el elaborador con submit envía; el apoyo de campo no", () => {
    expect(accionesFlujo(analista, ["elaborador"], st("borrador"), false)).toEqual(["enviar"]);
    expect(accionesFlujo(analista, ["apoyo_campo"], st("borrador"), false)).toEqual([]);
    expect(accionesFlujo(admin, [], st("borrador"), false)).toEqual(["enviar"]);
  });

  it("accionesFlujo en enviado: sin revisor, el consultor valida; con revisor, no", () => {
    expect(accionesFlujo(consultor, ["consultor_validador"], st("enviado"), false)).toEqual(["validar", "reabrir"]);
    expect(accionesFlujo(consultor, ["consultor_validador"], st("enviado"), true)).toEqual(["reabrir"]);
    expect(accionesFlujo(revisor, ["revisor"], st("enviado"), true)).toEqual(["tomar_revision"]);
  });

  it("accionesFlujo en enviado: el admin aprueba, rechaza y reabre", () => {
    const a = accionesFlujo(admin, [], st("enviado"), true);
    expect(a).toContain("aprobar");
    expect(a).toContain("rechazar");
    expect(a).toContain("tomar_revision");
    expect(a).not.toContain("validar");
  });

  it("accionesFlujo en en_revision", () => {
    expect(accionesFlujo(revisor, ["revisor"], st("en_revision"), true)).toEqual(["revisar"]);
    expect(accionesFlujo(revisor, ["revisor"], st("en_revision"), true)).not.toContain("devolver");
    expect(accionesFlujo(consultor, ["consultor_validador"], st("en_revision"), true)).toEqual(["devolver", "reabrir"]);
  });

  it("accionesFlujo en revisado y validado", () => {
    expect(accionesFlujo(consultor, ["consultor_validador"], st("revisado"), true)).toEqual(["devolver", "validar", "reabrir"]);
    expect(accionesFlujo(consultor, ["consultor_validador"], st("validado"), true)).toEqual(["devolver", "aprobar", "reabrir"]);
    expect(accionesFlujo(consultor, ["consultor_validador"], st("validado"), true)).not.toContain("rechazar");
  });

  it("accionesFlujo en devuelto: solo el elaborador abre la corrección", () => {
    expect(accionesFlujo(analista, ["elaborador"], st("devuelto"), false)).toEqual(["corregir"]);
    expect(accionesFlujo(consultor, ["consultor_validador"], st("devuelto"), false)).toEqual([]);
  });

  it("accionesFlujo en aprobado, cerrado y rechazado", () => {
    expect(accionesFlujo(consultor, ["consultor_validador"], st("aprobado"), false)).toEqual(["cerrar", "reabrir"]);
    expect(accionesFlujo(admin, [], st("cerrado"), false)).toEqual([]);
    expect(accionesFlujo(admin, [], st("rechazado"), false)).toEqual([]);
  });

  it("puedePreparar: borrador, proyecto activo, facultad y función", () => {
    const activo = { status: "activo" };
    expect(puedePreparar(analista, ["elaborador"], st("borrador"), activo)).toBe(true);
    expect(puedePreparar(analista, ["apoyo_campo"], st("borrador"), activo)).toBe(true);
    expect(puedePreparar(analista, ["observador"], st("borrador"), activo)).toBe(false);
    expect(puedePreparar(analista, ["elaborador"], st("enviado"), activo)).toBe(false);
    expect(puedePreparar(analista, ["elaborador"], st("devuelto"), activo)).toBe(false);
    expect(puedePreparar(analista, ["elaborador"], st("borrador"), { status: "suspendido" })).toBe(false);
    expect(puedePreparar(admin, [], st("borrador"), activo)).toBe(true);
    expect(puedePreparar(sesion(["viewer"], []), ["elaborador"], st("borrador"), activo)).toBe(false);
  });

  it("puedeCrearDiagnostico y motivoCandado", () => {
    expect(puedeCrearDiagnostico(analista, ["elaborador"])).toBe(true);
    expect(puedeCrearDiagnostico(analista, ["apoyo_campo"])).toBe(false);
    expect(puedeCrearDiagnostico(admin, [])).toBe(true);
    expect(motivoCandado(st("borrador"), { status: "activo" })).toBeNull();
    expect(motivoCandado(st("enviado"), { status: "activo" })).toMatch(/Enviado.*reabrir/);
    expect(motivoCandado(st("devuelto"), { status: "activo" })).toMatch(/Abrir corrección/);
    expect(motivoCandado(st("borrador"), { status: "cerrado" })).toMatch(/proyecto no está activo/);
  });
});

// ── Instrumentos y perfil ───────────────────────────────────────────────────
describe("instrumentos y perfil", () => {
  it("instrumentosPara: DIS, módulos y giro, en ese orden", () => {
    const r = instrumentosPara("comercio", ["prevencion_perdidas", "vulnerabilidades_controles"], biblioteca).map((i) => i.code);
    expect(r).toEqual(["DIS", "DIS-VUL", "DIS-PP", "DIS-G-COM"]);
    expect(instrumentosPara(null, [], biblioteca).map((i) => i.code)).toEqual(["DIS"]);
  });

  it("giro y módulos se deducen de los instrumentos", () => {
    expect(giroDeInstrumentos(["DIS", "DIS-G-REST"])).toBe("restaurante_hotel");
    expect(giroDeInstrumentos(["DIS"])).toBeNull();
    expect(modulosDeInstrumentos(["DIS", "DIS-PC", "DIS-PERC"])).toEqual(["percepcion_cultura", "proteccion_civil"]);
  });

  it("perfilDe usa integral_profile y, sin él, lo deduce", () => {
    const ins = instrumentosPara("bodega_almacen", ["prevencion_perdidas"], biblioteca);
    expect(perfilDe(diag(), ins)).toMatchObject({ giro: "bodega_almacen", modulos: ["prevencion_perdidas"], ficha: {} });
    const conPerfil = diag({ integral_profile: { version: 1, giro: "comercio", modulos: ["proteccion_civil"], ficha: { responsable: "Consultor" }, metodo: {}, perfil: {} } });
    expect(perfilDe(conPerfil, ins)).toMatchObject({ giro: "comercio", modulos: ["proteccion_civil"], ficha: { responsable: "Consultor" } });
  });

  it("prevención de pérdidas se sugiere en comercio, restaurante, bodega y plaza", () => {
    const con = GIROS.filter((g) => g.modulosSugeridos.includes("prevencion_perdidas")).map((g) => g.id).sort();
    expect(con).toEqual(["bodega_almacen", "comercio", "plaza_comercial", "restaurante_hotel"]);
  });

  it("preguntasPorInstrumento agrupa y ordena", () => {
    const e = expedienteVacio();
    e.instrumentos = instrumentosPara("comercio", [], biblioteca);
    e.secciones = [
      { id: "s2", instrument_version_id: "v-DIS", code: "DIS-AMB", title: "Entorno", methodology_level: "contexto", phase: 2, sort_order: 20 },
      { id: "s1", instrument_version_id: "v-DIS", code: "DIS-CTX", title: "Contexto", methodology_level: "contexto", phase: 1, sort_order: 10 },
      { id: "s3", instrument_version_id: "v-DIS-G-COM", code: "G-ESP", title: "Giro", methodology_level: "diagnostico", phase: 3, sort_order: 10 },
    ];
    const q = (id: string, sec: string, code: string, sort: number) => ({ id, instrument_version_id: "", section_id: sec, code, text: code,
      help_text: null, answer_type: "si_no_ns" as const, options: null, is_critical: false, requires_evidence: false, sort_order: sort });
    e.preguntas = [q("q2", "s1", "DIS-02", 20), q("q1", "s1", "DIS-01", 10), q("q5", "s2", "DIS-05", 50), q("g1", "s3", "G-COM-01", 10)];
    const r = preguntasPorInstrumento(e);
    expect(r.map((x) => x.instrumento.code)).toEqual(["DIS", "DIS-G-COM"]);
    expect(r[0].secciones.map((s) => s.seccion.code)).toEqual(["DIS-CTX", "DIS-AMB"]);
    expect(r[0].secciones[0].preguntas.map((p) => p.code)).toEqual(["DIS-01", "DIS-02"]);
  });
});

// ── Hallazgos, matriz y pendientes ──────────────────────────────────────────
describe("ficha de hallazgo y matriz", () => {
  it("fichaHallazgo arma los 14 campos", () => {
    const f = fichaHallazgo(expedienteSimulado(), "h1");
    expect(f).toMatchObject({
      codigo: "H-01",
      area: "Acceso principal",
      amenaza: "Intrusión fuera del horario",
      dimensionPestel: "social",
      vulnerabilidad: "V-01 Cerradura dañada",
      nivel: "medio", // residual vigente 3×3
      accion: "Cambiar chapa", // la de plazo más próximo
      responsable: "Mantenimiento",
      plazo: "2026-12-20",
      indicador: "Chapa instalada",
      modulo: "vulnerabilidades_controles",
      tipoDato: "dato",
      escenarios: ["ESC-01"],
      modulosRelacionados: ["proteccion_civil"],
    });
    expect(f.evidencia).toBe("Foto del recorrido · 2 archivos de evidencia");
    expect(f.controles).toBe("Cámara en acceso; Vigilante en turno nocturno");
  });

  it("sin escenario, la ficha usa lo capturado en ella y la severidad", () => {
    const f = fichaHallazgo(expedienteSimulado(), "h2");
    expect(f).toMatchObject({ amenaza: "Conato de incendio", dimensionPestel: "legal", nivel: "alto", accion: "", responsable: "", plazo: null });
    expect(fichasHallazgos(expedienteSimulado()).map((x) => x.codigo)).toEqual(["H-01", "H-02"]);
  });

  it("matrizRiesgos ordena por nivel, prioridad y código", () => {
    const m = matrizRiesgos(expedienteSimulado());
    expect(m.map((f) => f.escenario.code)).toEqual(["ESC-01", "ESC-02", "ESC-03"]);
    expect(m[0]).toMatchObject({ nivel: "medio", modulo: "vulnerabilidades_controles" });
    expect(m[0].inherente?.score).toBe(16);
    expect(m[0].residual?.score).toBe(9);
    expect(m[0].controles.map((c) => c.code)).toEqual(["C-01"]);
    expect(m[2].nivel).toBeNull();
  });

  it("posiblesDuplicados compara títulos sin acentos ni mayúsculas", () => {
    expect(posiblesDuplicados([
      { id: "a", title: "Iluminación deficiente" },
      { id: "b", title: "ILUMINACION  deficiente." },
      { id: "c", title: "Otra cosa" },
    ])).toEqual([["a", "b"]]);
  });

  it("pendientesEnvio repite las reglas de mdesr_check_submission", () => {
    const e = expedienteSimulado();
    e.preguntas = [
      { id: "q1", instrument_version_id: "v", section_id: "s", code: "DIS-09", text: "", help_text: null, answer_type: "si_no_ns",
        options: null, is_critical: true, requires_evidence: false, sort_order: 1 },
      { id: "q2", instrument_version_id: "v", section_id: "s", code: "DIS-10", text: "", help_text: null, answer_type: "si_no_ns",
        options: null, is_critical: false, requires_evidence: false, sort_order: 2 },
    ];
    e.respuestas = [{ id: "r", assessment_id: "a1", question_id: "q1", area_id: null, answer_value: "no", answer_numeric: null,
      answer_options: null, not_applicable: false, comment: null, ...base }];
    e.factores[0].has_statistics = true;
    const p = pendientesEnvio(e);
    expect(p).toContain("1 pregunta sin contestar");
    expect(p).toContain('1 pregunta crítica con "no" sin hallazgo');
    expect(p).toContain("1 escenario sin evaluación inherente");
    expect(p.some((x) => x.includes("residual menor"))).toBe(true);
    expect(p).toContain("1 factor o amenaza con cifras sin fuente");

    // Con control eficaz, hallazgo de la pregunta crítica, fuente y todo contestado: solo falta el escenario sin evaluar.
    e.eficacias = [{ id: "cer", control_id: "c1", rating: "adecuada", method: "prueba", justification: "x".repeat(12), evidence_id: null, evaluated_by: "u", evaluated_at: "" }];
    e.evalControles = [{ risk_evaluation_id: "ev-r1", control_id: "c1", effectiveness_review_id: "cer" }];
    e.hallazgos[1].question_id = "q1";
    e.factorFuentes = [{ a: "f1", b: "fu1" }];
    e.respuestas.push({ ...e.respuestas[0], id: "r2", question_id: "q2", answer_value: null, not_applicable: true });
    e.evaluaciones.push(evaluacion("ev-i3", "e3", "inherente", 1, 1));
    expect(pendientesEnvio(e)).toEqual([]);
  });
});

// ── Percepción ──────────────────────────────────────────────────────────────
describe("percepción", () => {
  it("con menos de 5 respuestas no se publica", () => {
    expect(resultadoPercepcion({ "4": 2, "5": 2, ns: 3 })).toEqual({ n: 4, promedio: null, publicable: false });
  });

  it("promedia de 1 a 5 sin contar No sé ni No aplica", () => {
    expect(resultadoPercepcion({ "1": 1, "3": 2, "5": 2, ns: 4, na: 1 })).toEqual({ n: 5, promedio: 3.4, publicable: true });
  });

  it("PER-02 se invierte en el resumen por dimensión", () => {
    const e = expedienteVacio();
    e.instrumentos = [{ instrumentId: "i", code: "DIS-PERC", name: "", versionId: "vp", versionLabel: "1.0" }];
    e.secciones = [{ id: "sent", instrument_version_id: "vp", code: "PER-ENT", title: "Percepción del entorno", methodology_level: "contexto", phase: 3, sort_order: 10 }];
    const q = (id: string, code: string) => ({ id, instrument_version_id: "vp", section_id: "sent", code, text: "", help_text: null,
      answer_type: "escala_1_5" as const, options: null, is_critical: false, requires_evidence: false, sort_order: 1 });
    e.preguntas = [q("p1", "PER-01"), q("p2", "PER-02")];
    const r = (id: string, question_id: string, dist: Record<string, number>) => ({ id, assessment_id: "a1", question_id, area_id: null,
      answer_value: null, answer_numeric: null, answer_options: { dist }, not_applicable: false, comment: null, ...base });
    e.respuestas = [r("r1", "p1", { "4": 6 }), r("r2", "p2", { "5": 6 })]; // PER-02 = 5 → invertida = 1
    expect(resumenPercepcion(e)).toEqual([{ dimension: "Percepción del entorno", promedio: 2.5, n: 6 }]);
    // Una pregunta con menos de 5 respuestas no entra al promedio ni baja la n que se publica con él.
    e.respuestas = [r("r1", "p1", { "4": 6 }), r("r2", "p2", { "5": 2 })];
    expect(resumenPercepcion(e)).toEqual([{ dimension: "Percepción del entorno", promedio: 4, n: 6 }]);
  });
});

// ── Plan de mejora ──────────────────────────────────────────────────────────
describe("plan de mejora", () => {
  it("grupoPlazo", () => {
    expect(grupoPlazo("inmediato")).toBe("inmediatas");
    expect(grupoPlazo("corto")).toBe("corto");
    expect(grupoPlazo("mediano")).toBe("seguimiento");
    expect(grupoPlazo("largo")).toBe("seguimiento");
  });

  it("esObservacion: sin responsable o sin fecha", () => {
    expect(esObservacion({ responsible_name: "Gerencia", due_date: "2027-01-01" })).toBe(false);
    expect(esObservacion({ responsible_name: "  ", due_date: "2027-01-01" })).toBe(true);
    expect(esObservacion({ responsible_name: "Gerencia", due_date: null })).toBe(true);
  });

  it("accionVencida solo si sigue abierta", () => {
    expect(accionVencida({ due_date: "2026-01-01", status: "pendiente" }, "2026-02-01")).toBe(true);
    expect(accionVencida({ due_date: "2026-01-01", status: "completada" }, "2026-02-01")).toBe(false);
    expect(accionVencida({ due_date: "2026-03-01", status: "en_proceso" }, "2026-02-01")).toBe(false);
  });

  it("rutaModulo", () => {
    expect(rutaModulo("riesgos", "abc")).toBe("/app/riesgos?diagnostico=abc");
    expect(rutaModulo("tratamiento")).toBe("/app/tratamiento");
  });
});

// ── Errores ─────────────────────────────────────────────────────────────────
describe("errorMdesr", () => {
  it("traduce los códigos de la base", () => {
    expect(errorMdesr({ code: "42501", message: "new row violates row-level security policy" }, "x")).toBe(MENSAJE_SIN_PERMISO);
    expect(errorMdesr({ code: "P0001", message: "No se puede enviar a revisión: 2 preguntas sin contestar." }, "x"))
      .toBe("No se puede enviar a revisión: 2 preguntas sin contestar.");
    expect(errorMdesr({ code: "23505" }, "x")).toMatch(/Ya existe un registro con ese código/);
    expect(errorMdesr({ code: "23514", message: 'violates check constraint "risk_evaluations_check"' }, "x")).toMatch(/justificación es muy corta/);
    expect(errorMdesr({ code: "23514", message: 'violates check constraint "action_items_check"' }, "x")).toMatch(/100 %/);
    expect(errorMdesr({ code: "23514", message: 'violates check constraint "findings_severity_check"' }, "x")).toMatch(/fuera de lo permitido/);
    expect(errorMdesr({ code: "23503" }, "x")).toMatch(/ligado a otros registros/);
    expect(errorMdesr({ code: "42P01" }, "x")).toBe(MENSAJE_FALTA_10);
    expect(errorMdesr({ code: "PGRST204" }, "x")).toBe(MENSAJE_SIN_EXTRAS);
    expect(errorMdesr({ message: "TypeError: Failed to fetch" }, "x")).toMatch(/Sin conexión/);
    expect(errorMdesr({ code: "XX000" }, "No se pudo")).toBe("No se pudo (XX000)");
    expect(errorMdesr(new MdesrError("Mensaje propio"), "x")).toBe("Mensaje propio");
    expect(errorMdesr(null, "Por defecto")).toBe("Por defecto");
  });
});

// ── Textos ──────────────────────────────────────────────────────────────────
const PROHIBIDOS = [/dictamen/i, /certifica/i, /registrada ante/i, /ley general/i];

describe("textos", () => {
  it("los catálogos no usan términos prohibidos", () => {
    const texto = JSON.stringify(Object.values(catalogos).filter((v) => typeof v !== "function"));
    for (const p of PROHIBIDOS) expect(texto).not.toMatch(p);
  });

  it("cada catálogo trae label(id)", () => {
    expect(GIROS.label("instalacion_critica")).toBe("Aeropuerto o instalación crítica");
    expect(MODULOS_INTEGRALES.label("proteccion_civil")).toBe("Evaluación de Protección Civil");
    expect(catalogos.ESTADOS_DIAGNOSTICO.label("en_revision")).toBe("En revisión");
    expect(catalogos.ACCIONES_FLUJO.label("corregir")).toBe("Abrir corrección");
    expect(catalogos.TIPOS_DATO.label(null)).toBe("");
    expect(catalogos.TIPOS_DATO.label("otro")).toBe("otro");
  });

  it("Protección Civil se presenta según Morelos y sin sustituir trámites", () => {
    const pc = MODULOS_INTEGRALES.find((m) => m.id === "proteccion_civil")!;
    expect(pc.aviso).toMatch(/Morelos/);
    expect(pc.aviso).toMatch(/No es una resolución de la autoridad/);
  });
});

// ── Script 15 ───────────────────────────────────────────────────────────────
describe("script 15", () => {
  const sql = readFileSync(resolve(__dirname, "../../../supabase/setup/propuestas/15-biblioteca-diagnostico-integral.sql"), "utf8");
  const json = sql.slice(sql.indexOf("$j$[") + 3, sql.indexOf("]$j$") + 1);
  type Ins = { code: string; secciones: [string, string, string, number][]; preguntas: (string | boolean | null | string[])[][] };
  const lib = JSON.parse(json) as Ins[];

  it("trae los 11 instrumentos con DIS primero", () => {
    expect(lib.map((i) => i.code)).toEqual(["DIS", "DIS-VUL", "DIS-PP", "DIS-PERC", "DIS-PC", "DIS-G-COM", "DIS-G-REST", "DIS-G-BOD", "DIS-G-PLAZA", "DIS-G-OFI", "DIS-G-CRIT"]);
    const usados = new Set([...MODULOS_INTEGRALES.map((m) => m.instrumento), ...GIROS.map((g) => g.instrumento)]);
    for (const i of lib.slice(1)) expect(usados.has(i.code)).toBe(true);
  });

  it("cada pregunta tiene sección, código único y tipo válido", () => {
    const tipos = ["", "si_no_ns", "escala_1_5", "opcion_unica", "texto", "numero"];
    for (const i of lib) {
      const secciones = new Set(i.secciones.map((s) => s[0]));
      const codigos = i.preguntas.map((p) => p[1]);
      expect(new Set(codigos).size).toBe(codigos.length);
      for (const p of i.preguntas) {
        expect(secciones.has(p[0] as string)).toBe(true);
        expect(tipos).toContain((p[4] as string) ?? "");
        if (p[4] === "opcion_unica") expect(Array.isArray(p[5])).toBe(true);
      }
      for (const s of i.secciones) expect(["contexto", "diagnostico", "evaluacion", "intervencion"]).toContain(s[2]);
    }
  });

  it("percepción tiene 15 preguntas en 7 dimensiones y críticas donde toca", () => {
    const perc = lib.find((i) => i.code === "DIS-PERC")!;
    expect(perc.preguntas).toHaveLength(15);
    expect(perc.secciones).toHaveLength(7);
    const criticas = lib.flatMap((i) => i.preguntas.filter((p) => p[6] === true).map((p) => p[1]));
    expect(criticas.sort()).toEqual(["DIS-09", "DIS-15", "DIS-16", "PC-04", "PC-07"]);
  });

  it("carga AM-01 a AM-21, la escala con las bandas del panel y sin términos prohibidos", () => {
    for (let n = 1; n <= 21; n++) expect(sql).toContain(`'AM-${String(n).padStart(2, "0")}'`);
    for (const b of BANDAS_PREDETERMINADAS) expect(sql).toContain(`'${b.level_code}', '${b.label}', ${b.min_score}, ${b.max_score}, '${b.color_hex}'`);
    const sinComentarios = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
    for (const p of PROHIBIDOS) expect(sinComentarios).not.toMatch(p);
    expect(sql).toContain("NOM-002-STPS-2010");
  });
});

// ── Consultas con un cliente simulado ───────────────────────────────────────
type Llamada = { tabla: string; op: string; payload?: unknown; filtros: [string, string, unknown][] };

function clienteSimulado(responder: (l: Llamada) => { data?: unknown; error?: { code?: string; message?: string } | null } = () => ({})) {
  const llamadas: Llamada[] = [];
  const from = (tabla: string) => {
    const l: Llamada = { tabla, op: "select", filtros: [] };
    const b: Record<string, unknown> = {};
    const encadenar = (nombre: string) => (...args: unknown[]) => { l.filtros.push([nombre, String(args[0]), args[1]]); return b; };
    for (const n of ["eq", "in", "is", "like", "order", "limit", "or", "not", "select"]) b[n] = encadenar(n);
    b.insert = (p: unknown) => { l.op = "insert"; l.payload = p; return b; };
    b.update = (p: unknown) => { l.op = "update"; l.payload = p; return b; };
    b.delete = () => { l.op = "delete"; return b; };
    b.then = (ok: (v: unknown) => unknown, err?: (e: unknown) => unknown) => {
      llamadas.push(l);
      const r = responder(l);
      return Promise.resolve({ data: r.data ?? (l.op === "update" || l.op === "delete" ? [{ id: "x" }] : []), error: r.error ?? null }).then(ok, err);
    };
    return b;
  };
  const rpc = (nombre: string, args: unknown) => {
    const l: Llamada = { tabla: nombre, op: "rpc", payload: args, filtros: [] };
    llamadas.push(l);
    const r = responder(l);
    return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
  };
  return { sb: { from, rpc } as unknown as SupabaseClient, llamadas };
}

const proyecto: ProyectoVisible = {
  id: "p1", code: "PRY-2026-001", name: "Tienda", status: "activo", current_phase: 3, sector_module: "empresarial_institucional",
  is_demo: false, client_id: "c1", client_name: "Cliente", start_date: null, target_end_date: null,
};

describe("consultas", () => {
  it("crearDiagnostico da de alta el diagnóstico y los instrumentos del giro y los módulos", async () => {
    const { sb, llamadas } = clienteSimulado();
    const id = await crearDiagnostico(sb, {
      proyecto, objetoId: "o1", siteId: "s1", kind: "diagnostico_inicial", giro: "comercio", modulos: ["prevencion_perdidas"],
      biblioteca, codigosExistentes: ["PRY-2026-001-D01"], extras: { columnas: true },
    });
    const alta = llamadas.find((l) => l.tabla === "assessments" && l.op === "insert")!;
    expect(alta.payload).toMatchObject({
      id, project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D02", methodology_version_id: "met",
      risk_scale_version_id: "esc", site_id: "s1", integral_profile: { giro: "comercio", modulos: ["prevencion_perdidas"] },
    });
    const ins = llamadas.find((l) => l.tabla === "assessment_instruments" && l.op === "insert")!;
    expect((ins.payload as { instrument_version_id: string }[]).map((x) => x.instrument_version_id)).toEqual(["v-DIS", "v-DIS-PP", "v-DIS-G-COM"]);
  });

  it("crearDiagnostico sin el 15 no manda sede ni perfil, y sin biblioteca avisa", async () => {
    const { sb, llamadas } = clienteSimulado();
    await crearDiagnostico(sb, {
      proyecto, objetoId: "o1", siteId: "s1", kind: "diagnostico_inicial", giro: null, modulos: [],
      biblioteca, codigosExistentes: [], extras: { columnas: false },
    });
    const alta = llamadas.find((l) => l.tabla === "assessments" && l.op === "insert")!.payload as Record<string, unknown>;
    expect(alta).not.toHaveProperty("site_id");
    expect(alta).not.toHaveProperty("integral_profile");
    await expect(crearDiagnostico(sb, {
      proyecto, objetoId: "o1", siteId: null, kind: "diagnostico_inicial", giro: null, modulos: [],
      biblioteca: { ...biblioteca, metodologia: null }, codigosExistentes: [], extras: { columnas: true },
    })).rejects.toThrow(/15-biblioteca-diagnostico-integral/);
  });

  it("guardarAccion completada manda fecha de término y avance 100 %", async () => {
    const { sb, llamadas } = clienteSimulado();
    await guardarAccion(sb, { project_id: "p1", recommendation_id: "r1", title: "Cambiar chapa", status: "completada", progress_pct: 40, resource: "Cerrajero" }, { columnas: true });
    const p = llamadas[0].payload as Record<string, unknown>;
    expect(p.progress_pct).toBe(100);
    expect(typeof p.completed_at).toBe("string");
    expect(p.resource).toBe("Cerrajero");
    await guardarAccion(sb, { id: "ac1", project_id: "p1", recommendation_id: "r1", title: "Cambiar chapa", status: "en_proceso", resource: "x" }, { columnas: false });
    const u = llamadas[1];
    expect(u.op).toBe("update");
    expect(u.payload).toMatchObject({ completed_at: null, status: "en_proceso" });
    expect(u.payload).not.toHaveProperty("resource");
  });

  it("un cambio que no toca filas se reporta como falta de permiso", async () => {
    const { sb } = clienteSimulado(() => ({ data: [] }));
    await expect(guardarHallazgo(sb, { id: "h1", assessment_id: "a1", code: "H-01", title: "t", description: "d", finding_type: "observacion", severity: "baja" }, { columnas: true }))
      .rejects.toThrow(MENSAJE_SIN_PERMISO);
  });

  it("evaluarRiesgo bloquea la justificación corta sin llamar a la base", async () => {
    const { sb, llamadas } = clienteSimulado();
    await expect(evaluarRiesgo(sb, {
      risk_scenario_id: "e1", assessment_id: "a1", evaluation_type: "residual", probability: 2, impact: 3, affects_life: false,
      requires_evacuation: false, structural_integrity: false, legal_compliance: false, justification: "corta pero de más de diez", controles: [],
    })).rejects.toThrow(/al menos 30 letras/);
    expect(llamadas).toHaveLength(0);
  });

  it("evaluarRiesgo agrega la evaluación, el aviso sin datos y los controles", async () => {
    const fila = evaluacion("nuevo", "e1", "inherente", 4, 4, "critico");
    const { sb, llamadas } = clienteSimulado((l) => (l.tabla === "risk_evaluations" && l.op === "insert" ? { data: [fila] } : {}));
    const r = await evaluarRiesgo(sb, {
      risk_scenario_id: "e1", assessment_id: "a1", evaluation_type: "inherente", probability: 4, impact: 4, affects_life: true,
      requires_evacuation: false, structural_integrity: false, legal_compliance: false, justification: "Accesos sin control nocturno",
      sinDatosProbabilidad: true, controles: [{ control_id: "c1", effectiveness_review_id: "cer" }],
    });
    expect(r.final_level).toBe("critico");
    const alta = llamadas.find((l) => l.tabla === "risk_evaluations" && l.op === "insert")!.payload as Record<string, unknown>;
    expect(alta.justification).toMatch(/^Probabilidad estimada por criterio profesional/);
    expect(alta).not.toHaveProperty("final_level");
    const ctl = llamadas.find((l) => l.tabla === "risk_evaluation_controls")!.payload as Record<string, unknown>[];
    expect(ctl).toEqual([{ risk_evaluation_id: alta.id, control_id: "c1", effectiveness_review_id: "cer" }]);
  });

  it("transicion pide comentario y muestra el mensaje de la base", async () => {
    const { sb } = clienteSimulado(() => ({ error: { code: "P0001", message: "No se puede enviar a revisión: 3 preguntas sin contestar." } }));
    await expect(transicion(sb, "a1", "devolver", "corto")).rejects.toThrow(/al menos 10 letras/);
    await expect(transicion(sb, "a1", "enviar")).rejects.toThrow("No se puede enviar a revisión: 3 preguntas sin contestar.");
  });
});
