// Página /app/tratamiento con un cliente de Supabase simulado.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// jsdom no trae ResizeObserver y las casillas de Radix lo usan.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

/** Elige una opción de un Select de Radix por el <select> nativo oculto que deja junto al botón. */
const elegir = async (etiqueta: string, opcion: string) => {
  const boton = screen.getByLabelText(etiqueta);
  const nativo = boton.parentElement!.querySelector("select")!;
  await waitFor(() => expect(within(nativo).getByText(opcion, { ignore: false })).toBeTruthy());
  const valor = [...nativo.options].find((o) => o.textContent === opcion)!.value;
  fireEvent.change(nativo, { target: { value: valor } });
};

const auth = { roles: ["admin"] as string[], caps: ["mdesr.prepare"] as string[], user: { id: "u-admin" } };
const hasCapability = (c: string) => auth.caps.includes(c);
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ roles: auth.roles, user: auth.user, hasCapability }),
}));
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

type Fila = Record<string, unknown>;
const proyecto = {
  id: "p1", code: "PRY-2026-001", name: "Tienda centro", status: "activo", current_phase: 5, sector_module: "empresarial_institucional",
  is_demo: false, client_id: "c1", client_name: "Comercial Acme", start_date: null, target_end_date: null,
};
const diagnostico = (status = "borrador") => ({
  id: "d1", project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D01", kind: "diagnostico_inicial", previous_assessment_id: null,
  methodology_version_id: "m1", risk_scale_version_id: "sv1", status, revision_no: 1, revision_started_at: "2026-11-01T00:00:00Z",
  fieldwork_start: null, fieldwork_end: null, summary: null, overall_level: null, validation_basis: null, approval_basis: null,
  closed_at: null, created_by: "u-admin", created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
  site_id: null, integral_profile: null,
});
const rec = (id: string, code: string, term: string) => ({
  id, assessment_id: "d1", code, title: `Recomendación ${code}`, description: "Descripción", solution_line: "fisico",
  priority: "alta", term, service_code: null, origin: "consultor", review_status: "aceptada",
});
const accion = (id: string, recId: string, extra: Fila = {}) => ({
  id, project_id: "p1", recommendation_id: recId, treatment_id: null, title: `Acción ${id}`, description: null,
  responsible_party: "cliente", responsible_name: "Gerente de tienda", due_date: "2099-01-31", status: "pendiente",
  progress_pct: 0, completed_at: null, verification_note: null, created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
  resource: null, indicator_note: null, closure_evidence: null, ...extra,
});

let datos: Record<string, Fila[]> = {};
let errores: Record<string, { code: string; message: string } | undefined> = {};
const llamadas: { tabla: string; op: string; valor?: unknown; filtros: unknown[][] }[] = [];

const datosBase = (): Record<string, Fila[]> => ({
  mdesr_project_overview: [proyecto],
  project_members: [],
  assessments: [diagnostico()],
  methodology_versions: [{ id: "m1", label: "M-DESR 1.0", published_at: "2026-11-23" }],
  risk_scales: [{ id: "rs1" }],
  risk_scale_versions: [{ id: "sv1", version_label: "1.0", published_at: "2026-11-23" }],
  risk_scale_levels: [],
  risk_level_bands: [],
  instruments: [],
  threat_catalog: [],
  study_objects: [],
  sites: [],
  assessment_instruments: [],
  risk_scenarios: [{
    id: "e1", assessment_id: "d1", code: "ESC-01", title: "Intrusión fuera del horario", threat_id: "t1", cause: null, description: null,
    consequence: "Pérdida de mercancía", area_id: null, priority_rank: 1, origin: "consultor", review_status: "aceptada",
  }],
  threats: [{ id: "t1", assessment_id: "d1", threat_catalog_id: null, name: "Intrusión", phenomenon: "delictivo", description: null, is_intentional: true, pestel_factor_id: null, has_statistics: false, origin: "consultor", review_status: "aceptada" }],
  recommendations: [rec("r1", "REC-01", "inmediato"), rec("r2", "REC-02", "corto"), rec("r3", "REC-03", "largo")],
  action_items: [
    accion("a1", "r1"),
    accion("a2", "r2", { responsible_name: null }),
    accion("a3", "r3", { status: "en_proceso", progress_pct: 30 }),
  ],
});

/** Consulta encadenable con filtros eq/in sobre los datos simulados. */
const consulta = (tabla: string) => {
  const registro = { tabla, op: "select", valor: undefined as unknown, filtros: [] as unknown[][] };
  let limite: number | null = null;
  const q: Record<string, unknown> = {};
  for (const m of ["select", "order", "is", "like", "or", "not"]) q[m] = () => q;
  q.limit = (n: number) => { limite = n; return q; };
  q.eq = (c: string, v: unknown) => { registro.filtros.push(["eq", c, v]); return q; };
  q.in = (c: string, v: unknown[]) => { registro.filtros.push(["in", c, v]); return q; };
  q.insert = (v: unknown) => { registro.op = "insert"; registro.valor = v; return q; };
  q.update = (v: unknown) => { registro.op = "update"; registro.valor = v; return q; };
  q.delete = () => { registro.op = "delete"; return q; };
  q.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => {
    if (registro.op !== "select") llamadas.push(registro);
    const error = errores[`${tabla}:${registro.op}`] ?? null;
    let data: unknown = null;
    if (!error && registro.op === "select") {
      let filas = datos[tabla] ?? [];
      for (const [tipo, c, v] of registro.filtros as [string, string, unknown][]) {
        filas = filas.filter((f) => !(c in f) || (tipo === "eq" ? f[c] === v : (v as unknown[]).includes(f[c])));
      }
      data = limite != null ? filas.slice(0, limite) : filas;
    } else if (!error && (registro.op === "update" || registro.op === "delete")) {
      data = [{ id: "x" }];
    }
    return Promise.resolve({ data, error }).then(ok, ko);
  };
  return q;
};
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => consulta(t),
    rpc: () => Promise.resolve({ data: [{ user_id: "u-admin", full_name: "Admin Uno" }], error: null }),
    storage: { from: () => ({ upload: () => Promise.resolve({ error: null }), createSignedUrl: () => Promise.resolve({ data: { signedUrl: "x" }, error: null }) }) },
  },
}));

import Tratamiento from "./Tratamiento";
import ProyectoPasos from "./ProyectoPasos";
import { AVISO_OBSERVACION, MENSAJE_FALTA_15, MENSAJE_SIN_PERMISO, reiniciarExtras } from "@/lib/mdesr";

const pintar = (ruta = "/app/tratamiento") => render(
  <MemoryRouter initialEntries={[ruta]}>
    <Routes>
      <Route path="/app/tratamiento" element={<Tratamiento />} />
      {/* Con ?diagnostico= la página abre el paso del proyecto. */}
      <Route path="/app/proyectos/:id/:paso" element={<ProyectoPasos />} />
    </Routes>
  </MemoryRouter>,
);
const abrirPlan = async () => {
  fireEvent.click(await screen.findByRole("tab", { name: "Plan de mejora" }));
  return screen.findByRole("table", { name: "Acciones: Inmediatas" });
};

describe("Tratamiento", () => {
  beforeEach(() => {
    auth.roles = ["admin"];
    auth.caps = ["mdesr.prepare"];
    datos = datosBase();
    errores = {};
    llamadas.length = 0;
    toast.mockClear();
    reiniciarExtras();
  });

  it("sin diagnóstico muestra las acciones en seguimiento con las vencidas primero", async () => {
    datos.action_items = [
      accion("a1", "r1", { title: "Cambiar chapas", due_date: "2099-02-01" }),
      accion("a2", "r2", { title: "Poner iluminación", due_date: "2020-01-10" }),
      accion("a3", "r3", { title: "Capacitar al personal", responsible_name: null, due_date: null }),
      accion("a4", "r3", { title: "Revisar extintores", status: "completada", progress_pct: 100, completed_at: "2026-11-02T00:00:00Z" }),
    ];
    pintar();
    expect(await screen.findByText("Acciones en seguimiento")).toBeInTheDocument();
    await screen.findByText("Poner iluminación");
    const filas = screen.getAllByRole("row").slice(1);
    expect(within(filas[0]).getByText("Poner iluminación")).toBeInTheDocument();
    expect(within(filas[0]).getByText("Vencida")).toBeInTheDocument();
    expect(within(filas[1]).getByText("Cambiar chapas")).toBeInTheDocument();
    // La completada no sale si no se piden las cerradas.
    expect(screen.queryByText("Revisar extintores")).not.toBeInTheDocument();
    const kpi = screen.getByText("Observaciones (sin responsable o fecha)").parentElement!;
    expect(within(kpi).getByText("1")).toBeInTheDocument();
    expect(within(screen.getByText("Vencidas").parentElement!).getByText("1")).toBeInTheDocument();
    expect(screen.getByText("Observación")).toBeInTheDocument();
  });

  it("agrupa el plan de mejora en inmediatas, corto plazo y seguimiento según el plazo", async () => {
    pintar("/app/tratamiento?diagnostico=d1");
    const inmediatas = await abrirPlan();
    expect(within(inmediatas).getByText("Acción a1")).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Acciones: Corto plazo" })).getByText("Acción a2")).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Acciones: Seguimiento" })).getByText("Acción a3")).toBeInTheDocument();
  });

  it("sin responsable o fecha la acción se marca como observación", async () => {
    pintar("/app/tratamiento?diagnostico=d1");
    await abrirPlan();
    const corto = screen.getByRole("table", { name: "Acciones: Corto plazo" });
    expect(within(corto).getByText("Observación")).toBeInTheDocument();
    expect(within(screen.getByRole("table", { name: "Acciones: Inmediatas" })).queryByText("Observación")).not.toBeInTheDocument();
    fireEvent.click(within(corto).getByRole("button", { name: "Editar" }));
    expect(await screen.findByText(AVISO_OBSERVACION)).toBeInTheDocument();
  });

  it("marcar una acción como completada manda la fecha de término y avance 100 %", async () => {
    pintar("/app/tratamiento?diagnostico=d1");
    await abrirPlan();
    const fila = screen.getByText("Acción a3").closest("tr")!;
    fireEvent.click(within(fila).getByRole("button", { name: "Editar" }));
    await screen.findByText("Editar acción");
    await elegir("Estado", "Completada");
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(llamadas.some((l) => l.tabla === "action_items" && l.op === "update")).toBe(true));
    const cambio = llamadas.find((l) => l.tabla === "action_items" && l.op === "update")!;
    const valor = cambio.valor as Fila;
    expect(valor.status).toBe("completada");
    expect(valor.progress_pct).toBe(100);
    expect(valor.completed_at).toBeTruthy();
    expect(cambio.filtros).toContainEqual(["eq", "id", "a3"]);
  });

  it("con el diagnóstico aprobado bloquea recomendaciones pero deja dar seguimiento a las acciones", async () => {
    datos.assessments = [diagnostico("aprobado")];
    pintar("/app/tratamiento?diagnostico=d1");
    fireEvent.click(await screen.findByRole("tab", { name: "Recomendaciones" }));
    await screen.findByText("Recomendación REC-01");
    expect(screen.queryByRole("button", { name: /Nueva recomendación/ })).not.toBeInTheDocument();
    expect(screen.getByText(/las acciones, indicadores y revisiones de seguimiento sí se pueden actualizar/)).toBeInTheDocument();
    await abrirPlan();
    expect(screen.getByRole("button", { name: /Nueva acción/ })).toBeInTheDocument();
  });

  it("sin la facultad de preparar no ofrece altas", async () => {
    auth.roles = ["analyst"];
    auth.caps = [];
    pintar("/app/tratamiento?diagnostico=d1");
    await abrirPlan();
    expect(screen.queryByRole("button", { name: /Nueva acción/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument();
  });

  it("si la base rechaza el cambio, muestra el error en español", async () => {
    errores["action_items:update"] = { code: "42501", message: "new row violates row-level security policy" };
    pintar("/app/tratamiento?diagnostico=d1");
    await abrirPlan();
    fireEvent.click(within(screen.getByText("Acción a1").closest("tr")!).getByRole("button", { name: "Editar" }));
    await screen.findByText("Editar acción");
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: MENSAJE_SIN_PERMISO, variant: "destructive" })));
  });

  it("da de alta un tratamiento ligado a una recomendación", async () => {
    pintar("/app/tratamiento?diagnostico=d1");
    fireEvent.click(await screen.findByRole("button", { name: /Agregar tratamiento/ }));
    await screen.findByText("Nuevo tratamiento");
    await elegir("Estrategia", "Reducir la probabilidad");
    fireEvent.change(screen.getByLabelText("Descripción"), { target: { value: "Instalar alarma con monitoreo" } });
    fireEvent.click(screen.getByLabelText("REC-01 Recomendación REC-01"));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(llamadas.some((l) => l.tabla === "treatment_recommendations")).toBe(true));
    const alta = llamadas.find((l) => l.tabla === "treatments" && l.op === "insert")!.valor as Fila;
    expect(alta).toMatchObject({ risk_scenario_id: "e1", strategy: "reducir_probabilidad", description: "Instalar alarma con monitoreo" });
    expect(llamadas.find((l) => l.tabla === "treatment_recommendations")!.valor).toEqual({ treatment_id: alta.id, recommendation_id: "r1" });
  });

  it("avisa si falta el script 15 y explica qué hacer cuando no hay proyectos", async () => {
    datos.methodology_versions = [];
    datos.mdesr_project_overview = [];
    datos.assessments = [];
    pintar();
    expect(await screen.findByText(MENSAJE_FALTA_15)).toBeInTheDocument();
    expect(screen.getByText(/Primero crea un proyecto/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a Proyectos" })).toBeInTheDocument();
  });
});
