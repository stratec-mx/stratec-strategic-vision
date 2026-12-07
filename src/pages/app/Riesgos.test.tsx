// Página /app/riesgos con un cliente de Supabase simulado.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// jsdom no trae ResizeObserver y las casillas de Radix lo usan.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

/** Elige una opción de un Select de Radix mediante su <select> nativo oculto. */
const elegir = async (etiqueta: string, opcion: string) => {
  const boton = await screen.findByLabelText(etiqueta);
  const nativo = boton.parentElement!.querySelector("select")!;
  await waitFor(() => expect([...nativo.options].map((o) => o.textContent)).toContain(opcion));
  const valor = [...nativo.options].find((o) => o.textContent === opcion)!.value;
  fireEvent.change(nativo, { target: { value: valor } });
};

const auth = { roles: ["consultant"] as string[], caps: ["mdesr.prepare", "mdesr.submit"] as string[], user: { id: "u1" } };
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ roles: auth.roles, user: auth.user, hasCapability: (c: string) => auth.caps.includes(c) }),
}));
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

// ── Datos ───────────────────────────────────────────────────────────────────
type Fila = Record<string, unknown>;
const evaluacion = (id: string, esc: string, tipo: string, p: number, i: number, nivel: string): Fila => ({
  id, risk_scenario_id: esc, assessment_id: "a1", assessment_revision_no: 1, evaluation_type: tipo, probability: p, impact: i,
  score: p * i, calculated_level: nivel, affects_life: false, requires_evacuation: false, structural_integrity: false,
  legal_compliance: false, final_level: nivel, escalation_applied: [], justification: "Valoración de prueba suficiente",
  supersedes_id: null, is_current: true, evaluated_by: "u1", evaluated_at: "2026-11-20T10:00:00Z",
});
const escenario = (id: string, code: string, title: string): Fila => ({
  id, assessment_id: "a1", code, title, threat_id: "t1", cause: null, description: null, consequence: "Pérdidas",
  area_id: null, priority_rank: null, origin: "consultor", review_status: "aceptada",
});

let datos: Record<string, Fila[]>;
const reiniciarDatos = (estado = "borrador") => {
  datos = {
    mdesr_project_overview: [{
      id: "p1", code: "PRY-2026-001", name: "Tienda centro", status: "activo", current_phase: 3, sector_module: "empresarial_institucional",
      is_demo: false, client_id: "c1", client_name: "Comercial Uno", start_date: null, target_end_date: null,
    }],
    project_members: [{ project_id: "p1", project_function: "elaborador", user_id: "u1", removed_at: null }],
    assessments: [{
      id: "a1", project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D01", kind: "diagnostico_inicial", previous_assessment_id: null,
      methodology_version_id: "met", risk_scale_version_id: "esc", status: estado, revision_no: 1, revision_started_at: "2026-11-01T00:00:00Z",
      fieldwork_start: null, fieldwork_end: null, summary: null, overall_level: null, validation_basis: null, approval_basis: null,
      closed_at: null, created_by: "u1", created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
      site_id: null, integral_profile: { version: 1, giro: "comercio", modulos: [], ficha: {}, metodo: {}, perfil: {} },
      findings: [{ count: 0 }], risk_scenarios: [{ count: 3 }], sede: null,
    }],
    methodology_versions: [{ id: "met", label: "M-DESR 1.0" }],
    risk_scales: [{ id: "rs" }],
    risk_scale_versions: [{ id: "esc", version_label: "1.0" }],
    risk_scale_levels: [],
    risk_level_bands: [],
    instruments: [],
    threat_catalog: [],
    study_objects: [{ id: "o1", client_id: "c1", name: "Tienda", object_type: "empresa", sector_module: "empresarial_institucional" }],
    sites: [],
    threats: [{ id: "t1", assessment_id: "a1", threat_catalog_id: null, name: "Intrusión", phenomenon: "delictivo", description: null,
      is_intentional: true, pestel_factor_id: null, has_statistics: false, origin: "consultor", review_status: "aceptada" }],
    risk_scenarios: [
      escenario("s1", "ESC-01", "Intrusión fuera del horario"),
      escenario("s2", "ESC-02", "Conato de incendio en cocina"),
      escenario("s3", "ESC-03", "Robo hormiga en bodega"),
    ],
    risk_evaluations: [evaluacion("e1", "s1", "inherente", 3, 3, "medio"), evaluacion("e2", "s2", "inherente", 4, 5, "critico")],
    controls: [{ id: "c1", assessment_id: "a1", code: "C-01", name: "Cerradura de la puerta trasera", description: null,
      control_nature: "preventivo", control_line: "fisico", status: "existente", area_id: null, asset_id: null, origin: "consultor", review_status: "aceptada" }],
    control_effectiveness_reviews: [{ id: "r1", control_id: "c1", rating: "adecuada", method: "observacion",
      justification: "Se probó y cierra bien", evidence_id: null, evaluated_by: "u1", evaluated_at: "2026-11-15T00:00:00Z" }],
    risk_scenario_controls: [{ risk_scenario_id: "s1", control_id: "c1" }],
  };
};

type Llamada = { tabla: string; op: string; payload?: unknown };
const llamadas: Llamada[] = [];

const consulta = (tabla: string) => {
  const l: Llamada = { tabla, op: "select" };
  const filtros: ((f: Fila) => boolean)[] = [];
  let limite: number | null = null;
  let conSelect = false;
  const q: Record<string, unknown> = {};
  for (const m of ["order", "like", "or", "not"]) q[m] = () => q;
  q.select = () => { conSelect = true; return q; };
  q.limit = (n: number) => { limite = n; return q; };
  q.eq = (c: string, v: unknown) => { filtros.push((f) => !(c in f) || f[c] === v); return q; };
  q.in = (c: string, v: unknown[]) => { filtros.push((f) => !(c in f) || v.includes(f[c])); return q; };
  q.is = (c: string, v: unknown) => { filtros.push((f) => !(c in f) || f[c] === v); return q; };
  q.insert = (p: unknown) => { l.op = "insert"; l.payload = p; return q; };
  q.update = (p: unknown) => { l.op = "update"; l.payload = p; return q; };
  q.delete = () => { l.op = "delete"; return q; };
  q.then = (ok: (v: unknown) => unknown) => {
    if (l.op !== "select") llamadas.push(l);
    let data: unknown;
    if (l.op === "insert" && tabla === "risk_evaluations" && conSelect) {
      const p = l.payload as Fila;
      const score = (p.probability as number) * (p.impact as number);
      const nivel = score >= 16 ? "critico" : score >= 10 ? "alto" : score >= 5 ? "medio" : "bajo";
      data = [{ ...p, score, calculated_level: nivel, final_level: nivel, escalation_applied: [], is_current: true,
        assessment_revision_no: 1, evaluated_by: "u1", evaluated_at: "2026-12-01T00:00:00Z" }];
    } else if (l.op === "select") {
      const filas = (datos[tabla] ?? []).filter((f) => filtros.every((fn) => fn(f)));
      data = limite === null ? filas : filas.slice(0, limite);
    } else {
      data = l.op === "insert" ? null : [{ id: "x" }];
    }
    return Promise.resolve({ data, error: null }).then(ok);
  };
  return q;
};
const rpc = vi.fn((nombre: string) =>
  Promise.resolve(nombre === "mdesr_project_people" ? { data: [{ user_id: "u1", full_name: "Consultora Uno" }], error: null } : { data: null, error: null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (t: string) => consulta(t), rpc: (n: string) => rpc(n) } }));

import { AYUDAS, MENSAJE_FALTA_15, reiniciarExtras } from "@/lib/mdesr";
import Riesgos from "./Riesgos";
import ProyectoPasos from "./ProyectoPasos";

const pintar = (ruta = "/app/riesgos?diagnostico=a1") => render(
  <MemoryRouter initialEntries={[ruta]}>
    <Routes>
      <Route path="/app/riesgos" element={<Riesgos />} />
      {/* Con ?diagnostico= la página abre el paso del proyecto. */}
      <Route path="/app/proyectos/:id/:paso" element={<ProyectoPasos />} />
    </Routes>
  </MemoryRouter>,
);

const codigosEnOrden = (tabla: HTMLElement) =>
  within(tabla).getAllByText(/^ESC-\d+$/).map((n) => n.textContent);

describe("Análisis de riesgos", { timeout: 20000 }, () => {
  beforeEach(() => {
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.prepare", "mdesr.submit"];
    reiniciarDatos();
    reiniciarExtras();
    llamadas.length = 0;
    toast.mockClear();
  });

  it("ordena la matriz por nivel vigente: crítico, medio y sin evaluar", async () => {
    pintar();
    await screen.findByText("Matriz de riesgos");
    const tabla = screen.getByText("Hallazgo(s)").closest("table")!;
    expect(codigosEnOrden(tabla)).toEqual(["ESC-02", "ESC-01", "ESC-03"]);
    expect(screen.getByRole("button", { name: /Nuevo escenario/ })).toBeInTheDocument();
    expect(screen.getByText(/Falta la evaluación inherente de: ESC-03/)).toBeInTheDocument();
  });

  it("registra una evaluación residual con los controles considerados y su eficacia", async () => {
    pintar();
    fireEvent.click(await screen.findByText("Intrusión fuera del horario"));
    await screen.findByText("Guardar evaluación");
    await elegir("Probabilidad", "2 · Improbable");
    await elegir("Impacto", "3 · Moderado");
    fireEvent.change(screen.getByLabelText("Justificación"), {
      target: { value: "La cerradura trasera reduce la probabilidad de intrusión fuera del horario." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar evaluación" }));

    await waitFor(() => expect(llamadas.some((l) => l.tabla === "risk_evaluation_controls")).toBe(true));
    const alta = llamadas.find((l) => l.tabla === "risk_evaluations" && l.op === "insert")!;
    expect(alta.payload).toMatchObject({
      risk_scenario_id: "s1", assessment_id: "a1", evaluation_type: "residual", probability: 2, impact: 3,
    });
    const ctrl = llamadas.find((l) => l.tabla === "risk_evaluation_controls")!;
    expect(ctrl.payload).toEqual([{ risk_evaluation_id: (alta.payload as Fila).id, control_id: "c1", effectiveness_review_id: "r1" }]);
    expect(await screen.findByText(/Resultado de la base/)).toBeInTheDocument();
  });

  it("explica probabilidad, impacto y tipo de evaluación al evaluar", async () => {
    pintar();
    fireEvent.click(await screen.findByText("Intrusión fuera del horario"));
    await screen.findByText("Guardar evaluación");
    expect(screen.getByText(AYUDAS.riesgo.probabilidad)).toBeInTheDocument();
    expect(screen.getByText(AYUDAS.riesgo.impacto)).toBeInTheDocument();
    expect(screen.getByText(AYUDAS.riesgo.tipo_evaluacion)).toBeInTheDocument();
  });

  it("no envía una justificación corta", async () => {
    pintar();
    fireEvent.click(await screen.findByText("Intrusión fuera del horario"));
    await screen.findByText("Guardar evaluación");
    await elegir("Probabilidad", "2 · Improbable");
    await elegir("Impacto", "2 · Menor");
    fireEvent.change(screen.getByLabelText("Justificación"), { target: { value: "Corta" } });
    expect(screen.getByText("5 de 30 letras como mínimo")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Guardar evaluación" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      title: "La justificación debe tener al menos 30 letras (residual).", variant: "destructive",
    })));
    expect(llamadas.filter((l) => l.tabla === "risk_evaluations")).toHaveLength(0);
  });

  it("con el diagnóstico enviado muestra el candado y oculta las altas", async () => {
    reiniciarDatos("enviado");
    pintar();
    await screen.findByText("Matriz de riesgos");
    expect(screen.getByText(/para cambiarlo hay que reabrirlo/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Nuevo escenario/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Agregar control/ })).not.toBeInTheDocument();
  });

  it("sin diagnóstico elegido lista todos los riesgos visibles por nivel", async () => {
    pintar("/app/riesgos");
    await screen.findByText("Riesgos por nivel de atención");
    const tabla = (await screen.findByText("Nivel vigente")).closest("table")!;
    await waitFor(() => expect(codigosEnOrden(tabla)).toEqual(["ESC-02", "ESC-01", "ESC-03"]));
    expect(within(tabla).getAllByRole("button", { name: "PRY-2026-001-D01" })).toHaveLength(3);
    expect(within(tabla).getByText("4 × 5 = 20")).toBeInTheDocument();
  });

  it("avisa que falta el script 15 si no hay metodología publicada", async () => {
    datos.methodology_versions = [];
    pintar("/app/riesgos");
    expect(await screen.findByText(MENSAJE_FALTA_15)).toBeInTheDocument();
  });
});
