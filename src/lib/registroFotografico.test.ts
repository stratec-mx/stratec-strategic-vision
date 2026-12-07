import { describe, expect, it, vi } from "vitest";
import {
  conteoFotos, esFotoPublicable, fotosHallazgos, nivelDe,
  type Accion, type Diagnostico, type Evidencia, type Expediente, type Hallazgo,
} from "@/lib/mdesr";
import {
  DIAGNOSTICO_INTEGRAL_ID, emptyDocumentData, findTemplate, normalizeDocumentData, normalizePhotoLog, photoLogConFotos,
  type PhotoLogEntry,
} from "@/lib/documentTemplates";
import { apartadosImpresos } from "@/lib/documentPdf";
import { documentoConRegistroFotografico, registroFotograficoDesdeExpediente } from "./diagnosticoIntegralDoc";
import {
  FOTO_EXCLUIDA, TEXTO_NO_DISPONIBLE, TEXTO_PENDIENTE, TEXTO_SIN_FOTO_PREVIA, cargarFotosRegistro, dibujarRegistroFotografico,
  filasRegistro, fotosParaDibujo, idsRegistro, leyendaFoto, quitarExcluidas, type FotoCargada, type ResultadoFoto,
} from "./registroFotograficoPdf";
import { crearCargadorFotos } from "./registroFotograficoCarga";

// ── Expediente simulado ─────────────────────────────────────────────────────
const diag: Diagnostico = {
  id: "a1", project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D01", kind: "diagnostico_inicial",
  previous_assessment_id: null, methodology_version_id: "met", risk_scale_version_id: "esc", status: "borrador", revision_no: 1,
  revision_started_at: "2026-12-01", fieldwork_start: null, fieldwork_end: null, summary: null, overall_level: null,
  validation_basis: null, approval_basis: null, closed_at: null, created_by: null, created_at: "2026-12-01", updated_at: "2026-12-01",
};
const base = { origin: "consultor" as const, review_status: "aceptada" as const };

const hallazgo = (id: string, code: string, severity: Hallazgo["severity"] = null): Hallazgo => ({
  id, assessment_id: "a1", code, title: `Hallazgo ${code}`, description: "d", finding_type: "vulnerabilidad_observada", severity,
  area_id: null, asset_id: null, question_id: null, criterion_id: null, observed_at: null, ...base,
});
const evidencia = (id: string, x: Partial<Evidencia> = {}): Evidencia => ({
  id, project_id: "p1", assessment_id: "a1", storage_path: `p1/${id}.jpg`, original_filename: `${id}.jpg`, mime_type: "image/jpeg",
  size_bytes: 1000, sha256: null, evidence_type: "foto", captured_at: null, captured_by: "u", description: `Foto ${id}`,
  contains_personal_data: false, status: "activa", created_at: "2026-12-01T10:00:00Z", ...x,
});
const accion = (id: string, recommendation_id: string, x: Partial<Accion> = {}): Accion => ({
  id, project_id: "p1", recommendation_id, treatment_id: null, title: `Acción ${id}`, description: null, responsible_party: "cliente",
  responsible_name: null, due_date: null, status: "en_proceso", progress_pct: 0, completed_at: null, verification_note: null,
  created_at: "2026-12-01", updated_at: "2026-12-01", ...x,
});

function expediente(): Expediente {
  return {
    diagnostico: diag, proyecto: null, objeto: null, sede: null, sedes: [], areas: [], instrumentos: [], secciones: [], preguntas: [],
    respuestas: [], factores: [], fuentes: [], factorFuentes: [], amenazas: [], amenazaFuentes: [],
    hallazgos: [hallazgo("h2", "H-02"), hallazgo("h1", "H-01", "alta"), hallazgo("h3", "H-03"), hallazgo("h4", "H-04")],
    vulnerabilidades: [], vulnHallazgos: [],
    evidencias: [
      evidencia("ev-antes", { captured_at: "2026-11-20", description: "Puerta sin cerradura" }),
      evidencia("ev-personal", { contains_personal_data: true }),
      evidencia("ev-retirada", { status: "retirada" }),
      evidencia("ev-pdf", { mime_type: "application/pdf" }),
      evidencia("ev-cierre-rec", { captured_at: "2026-12-05", description: "Cerradura instalada" }),
      evidencia("ev-cierre-trat"),
      evidencia("ev-cierre-cancelada"),
      evidencia("ev-cierre-personal", { contains_personal_data: true }),
      evidencia("ev-h3"),
    ],
    hallazgoEvidencias: [
      { a: "h1", b: "ev-antes" }, { a: "h1", b: "ev-personal" }, { a: "h1", b: "ev-retirada" }, { a: "h1", b: "ev-pdf" },
      { a: "h2", b: "ev-personal" },
      { a: "h3", b: "ev-h3" },
    ],
    controles: [], eficacias: [],
    escenarios: [{ id: "e1", assessment_id: "a1", code: "ESC-01", title: "Intrusión", threat_id: "t1", cause: null, description: null,
      consequence: "Robo", area_id: null, priority_rank: 1, ...base }],
    escHallazgos: [{ a: "e1", b: "h4" }],
    escVulns: [], escControles: [],
    evaluaciones: [{
      id: "i1", risk_scenario_id: "e1", assessment_id: "a1", assessment_revision_no: 1, evaluation_type: "inherente", probability: 5,
      impact: 4, score: 20, calculated_level: nivelDe(20), affects_life: false, requires_evacuation: false, structural_integrity: false,
      legal_compliance: false, final_level: nivelDe(20), escalation_applied: [], justification: "x".repeat(30), supersedes_id: null,
      is_current: true, evaluated_by: "u", evaluated_at: "2026-12-01",
    }],
    evalControles: [],
    tratamientos: [{ id: "tr1", risk_scenario_id: "e1", strategy: "reducir_probabilidad", description: "Reforzar accesos",
      justification: null, target_level: "bajo", owner_party: "cliente", ...base }],
    recomendaciones: [
      { id: "rec1", assessment_id: "a1", code: "REC-01", title: "Cambiar cerradura", description: "d", solution_line: "fisico",
        priority: "alta", term: "inmediato", service_code: null, ...base },
      { id: "rec2", assessment_id: "a1", code: "REC-02", title: "Otra", description: "d", solution_line: "fisico",
        priority: "media", term: "corto", service_code: null, ...base },
    ],
    tratRecs: [],
    recHallazgos: [{ a: "rec1", b: "h1" }],
    acciones: [
      accion("ac1", "rec1", { status: "completada" }),
      accion("ac2", "rec1", { status: "cancelada" }),
      accion("ac3", "rec2", { treatment_id: "tr1" }),
    ],
    accionEvidencias: [
      { a: "ac1", b: "ev-cierre-rec" }, { a: "ac1", b: "ev-cierre-personal" }, { a: "ac1", b: "ev-antes" },
      { a: "ac2", b: "ev-cierre-cancelada" },
      { a: "ac3", b: "ev-cierre-trat" },
    ],
    indicadores: [], mediciones: [], seguimientos: [], aprobaciones: [], comentarios: [], visitas: [],
    extras: { columnas: true },
  };
}

// ── Derivación antes / después ──────────────────────────────────────────────
describe("fotosHallazgos", () => {
  const porId = (exp: Expediente) => Object.fromEntries(fotosHallazgos(exp).map((f) => [f.findingId, f]));
  const ids = (evs: Evidencia[]) => evs.map((e) => e.id);

  it("antes: imágenes activas ligadas al hallazgo, sin datos personales, retiradas ni archivos que no son imagen", () => {
    expect(ids(porId(expediente()).h1.antes)).toEqual(["ev-antes"]);
    expect(porId(expediente()).h2.antes).toEqual([]);
  });

  it("después: cierre de las acciones de sus recomendaciones, sin canceladas, personales ni repetidas con el antes", () => {
    expect(ids(porId(expediente()).h1.despues)).toEqual(["ev-cierre-rec"]);
  });

  it("después: por escenario → tratamiento → acción solo si su recomendación no está ligada a hallazgos", () => {
    const f = porId(expediente()).h4;
    expect(f.antes).toEqual([]);
    expect(ids(f.despues)).toEqual(["ev-cierre-trat"]);
  });

  it("después: una acción de otro hallazgo con el tratamiento de un escenario compartido no cierra este", () => {
    const exp = expediente();
    // h1 y h4 comparten el escenario e1; la acción ac4 es de rec1 (de h1) con el tratamiento de e1.
    exp.escHallazgos.push({ a: "e1", b: "h1" });
    exp.acciones.push(accion("ac4", "rec1", { treatment_id: "tr1" }));
    exp.evidencias.push(evidencia("ev-cierre-h1-esc"));
    exp.accionEvidencias.push({ a: "ac4", b: "ev-cierre-h1-esc" });
    exp.recHallazgos.push({ a: "rec2", b: "h2" }); // rec2 ya ligada: ac3 deja de contar por escenario
    const f = porId(exp);
    expect(ids(f.h1.despues).sort()).toEqual(["ev-cierre-h1-esc", "ev-cierre-rec"]);
    expect(f.h4.despues).toEqual([]);
    expect(ids(f.h2.despues)).toEqual(["ev-cierre-trat"]);
  });

  it("sin acciones con fotos queda pendiente de cierre (después vacío)", () => {
    const f = porId(expediente()).h3;
    expect(ids(f.antes)).toEqual(["ev-h3"]);
    expect(f.despues).toEqual([]);
  });

  it("ordena por código y cuenta antes y después", () => {
    expect(fotosHallazgos(expediente()).map((f) => f.findingId)).toEqual(["h1", "h2", "h3", "h4"]);
    expect(conteoFotos(expediente())).toEqual({
      h1: { antes: 1, despues: 1 }, h2: { antes: 0, despues: 0 }, h3: { antes: 1, despues: 0 }, h4: { antes: 0, despues: 1 },
    });
  });

  it("esFotoPublicable", () => {
    expect(esFotoPublicable({ mime_type: "image/png", status: "activa", contains_personal_data: false })).toBe(true);
    expect(esFotoPublicable({ mime_type: "image/png", status: "retirada", contains_personal_data: false })).toBe(false);
    expect(esFotoPublicable({ mime_type: "image/png", status: "activa", contains_personal_data: true })).toBe(false);
    expect(esFotoPublicable({ mime_type: "video/mp4", status: "activa", contains_personal_data: false })).toBe(false);
  });
});

// ── Contenido del documento ─────────────────────────────────────────────────
describe("registroFotograficoDesdeExpediente", () => {
  it("guarda solo ids, fechas y leyendas; omite hallazgos sin fotos", () => {
    const log = registroFotograficoDesdeExpediente(expediente());
    expect(log.map((e) => e.code)).toEqual(["H-01", "H-03", "H-04"]);
    const h1 = log[0];
    expect(h1).toEqual({
      findingId: "h1", code: "H-01", title: "Hallazgo H-01", severity: "alta",
      before: [{ evidenceId: "ev-antes", date: "2026-11-20", caption: "Puerta sin cerradura", include: true }],
      after: [{ evidenceId: "ev-cierre-rec", date: "2026-12-05", caption: "Cerradura instalada", include: true }],
    });
    expect(JSON.stringify(log)).not.toMatch(/storage_path|p1\/ev|ev-personal|ev-retirada/);
  });

  it("sin severidad usa el nivel del escenario; sin fecha de captura, la de registro", () => {
    const h4 = registroFotograficoDesdeExpediente(expediente()).find((e) => e.code === "H-04")!;
    expect(h4.severity).toBe("critica");
    expect(h4.after[0].date).toBe("2026-12-01");
  });

  it("conserva las fotos que se habían quitado al volver a traer", () => {
    const previo = registroFotograficoDesdeExpediente(expediente());
    previo[0].before[0].include = false;
    const nuevo = registroFotograficoDesdeExpediente(expediente(), previo);
    expect(nuevo[0].before[0].include).toBe(false);
    expect(nuevo[0].after[0].include).toBe(true);
  });

  it("documentoConRegistroFotografico agrega el registro y normalizeDocumentData lo conserva", () => {
    const t = findTemplate(DIAGNOSTICO_INTEGRAL_ID)!;
    const doc = documentoConRegistroFotografico(expediente(), emptyDocumentData(t));
    expect(doc.photoLog).toHaveLength(3);
    expect(doc.findings).toHaveLength(4);
    const guardado = normalizeDocumentData(t, JSON.parse(JSON.stringify(doc)));
    expect(guardado.photoLog).toEqual(doc.photoLog);
    expect(normalizeDocumentData(t, {}).photoLog).toBeUndefined();
  });

  it("normalizePhotoLog descarta renglones mal formados", () => {
    const log = normalizePhotoLog([
      null, { code: "sin id" },
      { findingId: "h9", code: "H-09", title: "T", severity: "rara", before: [{ evidenceId: "e1" }, { caption: "sin id" }], after: "x" },
    ]);
    expect(log).toEqual([{ findingId: "h9", code: "H-09", title: "T", severity: "media",
      before: [{ evidenceId: "e1", date: "", caption: "", include: true }], after: [] }]);
  });

  it("la plantilla integral tiene el apartado entre el plan de mejora y los anexos", () => {
    const tipos = findTemplate(DIAGNOSTICO_INTEGRAL_ID)!.blocks.map((b) => ("key" in b ? `${b.type}:${b.key}` : b.type));
    const i = tipos.indexOf("photos");
    expect(tipos[i - 1]).toBe("actions");
    expect(tipos[i + 1]).toBe("text:anexos");
  });
});

// ── PDF ─────────────────────────────────────────────────────────────────────
const item = (evidenceId: string, include = true, caption = `Foto ${evidenceId}`) => ({ evidenceId, date: "2026-12-05", caption, include });
const entrada = (x: Partial<PhotoLogEntry> = {}): PhotoLogEntry => ({
  findingId: "h1", code: "H-01", title: "Puerta", severity: "alta", before: [item("a1")], after: [item("d1")], ...x,
});

function docSimulado() {
  const textos: string[] = [];
  const imagenes: unknown[][] = [];
  const doc = {
    setFont: vi.fn(), setFontSize: vi.fn(), setTextColor: vi.fn(), setFillColor: vi.fn(), setDrawColor: vi.fn(), setLineWidth: vi.fn(),
    rect: vi.fn(), line: vi.fn(),
    text: vi.fn((t: string | string[]) => { textos.push(...(Array.isArray(t) ? t : [t])); }),
    addImage: vi.fn((...a: unknown[]) => { imagenes.push(a); }),
    getTextWidth: (t: string) => t.length * 4,
    splitTextToSize: (t: string) => [t],
  };
  return { doc, textos, imagenes };
}

describe("registro fotográfico en el PDF", () => {
  it("filasRegistro: solo fotos elegidas, empareja antes con después y marca pendiente", () => {
    const filas = filasRegistro([
      entrada({ before: [item("a1"), item("a2")], after: [item("d1"), item("d2", false)] }),
      entrada({ findingId: "h2", after: [] }),
      entrada({ findingId: "h3", before: [item("x", false)], after: [item("y", false)] }),
    ]);
    expect(filas).toHaveLength(2);
    expect(filas[0].pares.map((p) => [p.antes?.evidenceId ?? null, p.despues?.evidenceId ?? null])).toEqual([["a1", "d1"], ["a2", null]]);
    expect(filas[0].pendiente).toBe(false);
    expect(filas[1].pendiente).toBe(true);
    expect(idsRegistro(filas)).toEqual(["a1", "d1", "a2"]);
    expect(leyendaFoto(item("a1"))).toBe("05/12/2026 · Foto a1");
  });

  it("cargarFotosRegistro: un error o un null quedan como no disponible; sin cargador, todas null", async () => {
    const foto: FotoCargada = { dataUrl: "data:image/jpeg;base64,xx", formato: "JPEG", ancho: 1600, alto: 1200 };
    const cargar = vi.fn(async (id: string) => {
      if (id === "malo") throw new Error("403");
      return id === "nulo" ? null : foto;
    });
    const m = await cargarFotosRegistro(["ok", "malo", "nulo"], cargar);
    expect(m.get("ok")).toBe(foto);
    expect(m.get("malo")).toBeNull();
    expect(m.get("nulo")).toBeNull();
    expect(cargar).toHaveBeenCalledTimes(3);
    expect([...(await cargarFotosRegistro(["a"], undefined)).values()]).toEqual([null]);
  });

  it("dibuja código, título, nivel, fotos con leyenda, pendiente y fotos no disponibles", () => {
    const { doc, textos, imagenes } = docSimulado();
    let y = 100;
    const ensure = vi.fn();
    const filas = filasRegistro([
      entrada(),
      entrada({ findingId: "h2", code: "H-02", title: "Cámara", severity: "baja", before: [item("roto")], after: [] }),
      entrada({ findingId: "h3", code: "H-03", title: "Solo después", before: [], after: [item("d3")] }),
    ]);
    const foto: FotoCargada = { dataUrl: "data:image/jpeg;base64,xx", formato: "JPEG", ancho: 800, alto: 600 };
    const fotos = new Map<string, FotoCargada | null>([["a1", foto], ["d1", foto], ["roto", null], ["d3", foto]]);
    dibujarRegistroFotografico({ doc, x: 54, ancho: 504, getY: () => y, setY: (v) => { y = v; }, ensure }, filas, fotos);

    expect(imagenes).toHaveLength(3);
    expect(imagenes[0][0]).toBe(foto.dataUrl);
    expect(imagenes[0][1]).toBe("JPEG");
    expect(textos).toContain("H-01  Puerta");
    expect(textos).toContain("RIESGO ALTO");
    expect(textos).toContain("RIESGO BAJO");
    expect(textos).toContain("ANTES");
    expect(textos).toContain("DESPUÉS");
    expect(textos).toContain("05/12/2026 · Foto a1");
    expect(textos).toContain(TEXTO_NO_DISPONIBLE);
    expect(textos).toContain(TEXTO_PENDIENTE);
    expect(textos).toContain(TEXTO_SIN_FOTO_PREVIA);
    expect(textos.join(" ")).not.toMatch(/certifica|dictamen|—/i);
    expect(ensure).toHaveBeenCalled();
    expect(y).toBeGreaterThan(100);
  });

  it("el apartado se imprime solo si hay fotos elegidas", () => {
    const t = findTemplate(DIAGNOSTICO_INTEGRAL_ID)!;
    const conFotos = { ...emptyDocumentData(t), photoLog: [entrada()] };
    const sinElegir = { ...emptyDocumentData(t), photoLog: [entrada({ before: [item("a", false)], after: [] })] };
    const tiene = (d: typeof conFotos) => apartadosImpresos(t, d).some((a) => a.b.type === "photos");
    expect(tiene(conFotos)).toBe(true);
    expect(tiene(sinElegir)).toBe(false);
    expect(photoLogConFotos(sinElegir.photoLog)).toEqual([]);
  });

  it("con fotos de después quitadas a mano no dice pendiente de cierre", () => {
    const filas = filasRegistro([entrada({ after: [item("d1", false)] })]);
    expect(filas[0].pendiente).toBe(false);
    const { doc, textos } = docSimulado();
    let y = 100;
    const foto: FotoCargada = { dataUrl: "data:image/jpeg;base64,xx", formato: "JPEG", ancho: 800, alto: 600 };
    dibujarRegistroFotografico({ doc, x: 54, ancho: 504, getY: () => y, setY: (v) => { y = v; }, ensure: vi.fn() }, filas, new Map([["a1", foto]]));
    expect(textos).not.toContain(TEXTO_PENDIENTE);
    expect(textos.join(" ")).not.toContain("Foto d1");
  });

  it("evidencia que dejó de ser publicable al generar: no se imprime ni su leyenda ni su lugar", async () => {
    const foto: FotoCargada = { dataUrl: "data:image/jpeg;base64,xx", formato: "JPEG", ancho: 800, alto: 600 };
    const log = [
      entrada({ before: [item("a1", true, "Puerta abierta")], after: [item("d-personal", true, "Placas del auto ABC123")] }),
      entrada({ findingId: "h2", code: "H-02", title: "Retirada", before: [item("a-retirada", true, "Texto retirado")], after: [] }),
    ];
    const cargadas = await cargarFotosRegistro(idsRegistro(filasRegistro(log)), async (id): Promise<ResultadoFoto> =>
      id === "a1" ? foto : FOTO_EXCLUIDA);
    const limpio = quitarExcluidas(log, cargadas);
    const filas = filasRegistro(limpio);
    expect(filas.map((f) => f.entrada.code)).toEqual(["H-01"]);
    expect(filas[0].pendiente).toBe(true);
    const { doc, textos, imagenes } = docSimulado();
    let y = 100;
    dibujarRegistroFotografico({ doc, x: 54, ancho: 504, getY: () => y, setY: (v) => { y = v; }, ensure: vi.fn() }, filas, fotosParaDibujo(cargadas));
    const todo = textos.join(" ");
    expect(todo).not.toMatch(/ABC123|Texto retirado|H-02/);
    expect(todo).not.toContain(TEXTO_NO_DISPONIBLE);
    expect(textos).toContain(TEXTO_PENDIENTE);
    expect(imagenes).toHaveLength(1);
    // Si todo queda excluido, el apartado no se imprime.
    const t = findTemplate(DIAGNOSTICO_INTEGRAL_ID)!;
    const soloExcluidas = quitarExcluidas([log[1]], cargadas);
    expect(apartadosImpresos(t, { ...emptyDocumentData(t), photoLog: soloExcluidas }).some((a) => a.b.type === "photos")).toBe(false);
  });

  it("salto de página dentro de un hallazgo: repite código y columnas, nada pasa del margen", () => {
    const { doc, textos, imagenes } = docSimulado();
    const BOTTOM = 720;
    let y = 100;
    let paginas = 1;
    const ensure = (h: number) => {
      if (y + h > BOTTOM) { y = 70; paginas++; }
    };
    const fotosIds = ["a1", "a2", "a3", "a4", "a5"];
    const filas = filasRegistro([entrada({ before: fotosIds.map((id) => item(id)), after: [item("d1")] })]);
    const foto: FotoCargada = { dataUrl: "data:image/jpeg;base64,xx", formato: "JPEG", ancho: 600, alto: 800 };
    const fotos = new Map<string, FotoCargada | null>([...fotosIds, "d1"].map((id) => [id, foto]));
    dibujarRegistroFotografico({ doc, x: 54, ancho: 504, getY: () => y, setY: (v) => { y = v; }, ensure }, filas, fotos);
    expect(paginas).toBeGreaterThan(1);
    expect(textos).toContain("H-01 (cont.)");
    expect(textos.filter((t) => t === "ANTES").length).toBe(paginas);
    expect(imagenes).toHaveLength(6);
    imagenes.forEach((a) => expect((a[3] as number) + (a[5] as number)).toBeLessThanOrEqual(BOTTOM));
  });
});

describe("crearCargadorFotos", () => {
  const sbSimulado = (fila: Record<string, unknown> | null) => {
    const createSignedUrl = vi.fn(async () => ({ data: { signedUrl: "https://x/firmada" }, error: null }));
    const consulta = { select: () => consulta, eq: () => consulta, limit: async () => ({ data: fila ? [fila] : [], error: null }) };
    const sb = { from: vi.fn(() => consulta), storage: { from: () => ({ createSignedUrl }) } };
    return { sb, createSignedUrl };
  };
  const fila = (x: Record<string, unknown>) => ({
    id: "e1", storage_path: "p1/e1.jpg", mime_type: "image/jpeg", status: "activa", contains_personal_data: false, ...x,
  });

  it.each([
    ["retirada", fila({ status: "retirada" })],
    ["con datos personales", fila({ contains_personal_data: true })],
    ["que no es imagen", fila({ mime_type: "application/pdf" })],
    ["borrada", null],
  ])("evidencia %s: excluida y sin pedir URL firmada", async (_n, f) => {
    const { sb, createSignedUrl } = sbSimulado(f);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(await crearCargadorFotos(sb as never)("e1")).toBe(FOTO_EXCLUIDA);
    expect(createSignedUrl).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("si la descarga falla queda en null (Foto no disponible)", async () => {
    const { sb, createSignedUrl } = sbSimulado(fila({}));
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 403 }));
    expect(await crearCargadorFotos(sb as never)("e1")).toBeNull();
    expect(createSignedUrl).toHaveBeenCalledWith("p1/e1.jpg", 120);
    fetchSpy.mockRestore();
  });
});
