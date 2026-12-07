// Proyecto por pasos (/app/proyectos/:id/:paso) con un cliente de Supabase simulado.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// jsdom no trae ResizeObserver y las casillas de Radix lo usan.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const auth = { roles: ["consultant"] as string[], caps: ["mdesr.prepare", "mdesr.submit"] as string[], user: { id: "u1" } };
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ roles: auth.roles, user: auth.user, hasCapability: (c: string) => auth.caps.includes(c) }),
}));
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

// ── Datos ───────────────────────────────────────────────────────────────────
type Fila = Record<string, unknown>;
const MOTIVO_RIESGOS = "Verificación rápida: solo observaciones";

let datos: Record<string, Fila[]>;
const reiniciarDatos = (estado = "borrador", omisiones?: Record<string, unknown>) => {
  datos = {
    mdesr_project_overview: [{
      id: "p1", code: "PRY-2026-001", name: "Tienda centro", status: "activo", current_phase: 3, sector_module: "empresarial_institucional",
      is_demo: false, client_id: "c1", client_name: "Comercial Uno", start_date: null, target_end_date: null,
    }],
    projects: [{
      id: "p1", code: "PRY-2026-001", name: "Tienda centro", client_id: "c1", sector_module: "empresarial_institucional", objective: null,
      scope: null, status: "activo", current_phase: 3, requires_independence: true, start_date: null, target_end_date: null, closed_at: null,
      owner_id: "u1", is_demo: false, created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
    }],
    project_members: [{
      id: "m1", project_id: "p1", project_function: "elaborador", user_id: "u1", removed_at: null, assigned_at: "2026-11-01T00:00:00Z", reason: "Inicio",
    }],
    project_phases: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
      project_id: "p1", phase: n, status: n === 1 ? "completada" : omisiones?.riesgos && (n === 5 || n === 6) ? "no_aplica" : "pendiente",
      notes: omisiones?.riesgos && (n === 5 || n === 6) ? MOTIVO_RIESGOS : null, started_at: null, completed_at: null, completed_by: null,
    })),
    assessments: [{
      id: "a1", project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D01", kind: "diagnostico_inicial", previous_assessment_id: null,
      methodology_version_id: "met", risk_scale_version_id: "esc", status: estado, revision_no: 1, revision_started_at: "2026-11-01T00:00:00Z",
      fieldwork_start: null, fieldwork_end: null, summary: null, overall_level: null, validation_basis: null,
      approval_basis: null, closed_at: null, created_by: "u1", created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
      site_id: "s1",
      integral_profile: { version: 1, giro: "comercio", modulos: [], ficha: { responsable: "Consultora" }, metodo: {}, perfil: {}, ...(omisiones ? { omisiones } : {}) },
      findings: [{ count: 0 }], risk_scenarios: [{ count: 0 }], sede: { name: "Sucursal Centro" },
    }],
    methodology_versions: [{ id: "met", label: "M-DESR 1.0", status: "publicada" }],
    risk_scales: [{ id: "rs", code: "MDESR-5X5" }],
    risk_scale_versions: [{ id: "esc", risk_scale_id: "rs", version_label: "1.0", status: "publicada" }],
    project_study_objects: [{ project_id: "p1", study_object_id: "o1", is_primary: true }],
    study_objects: [{ id: "o1", client_id: "c1", name: "Tienda", object_type: "empresa", sector_module: "empresarial_institucional" }],
    sites: [{ id: "s1", study_object_id: "o1", name: "Sucursal Centro", municipality: "Cuernavaca", state: "Morelos", is_primary: true }],
    documents: [],
  };
};

type Llamada = { tabla: string; op: string; payload?: unknown; filtros: [string, unknown][] };
const llamadas: Llamada[] = [];

const consulta = (tabla: string) => {
  const l: Llamada = { tabla, op: "select", filtros: [] };
  let limite: number | null = null;
  const q: Record<string, unknown> = {};
  for (const m of ["order", "like", "or", "not", "select", "single"]) q[m] = () => q;
  q.limit = (n: number) => { limite = n; return q; };
  q.eq = (c: string, v: unknown) => { l.filtros.push([c, v]); return q; };
  q.in = (c: string, v: unknown[]) => { l.filtros.push([c, v]); return q; };
  q.is = (c: string, v: unknown) => { l.filtros.push([c, v]); return q; };
  q.insert = (p: unknown) => { l.op = "insert"; l.payload = p; return q; };
  q.update = (p: unknown) => { l.op = "update"; l.payload = p; return q; };
  q.delete = () => { l.op = "delete"; return q; };
  q.then = (ok: (v: unknown) => unknown) => {
    if (l.op !== "select") llamadas.push(l);
    let data: unknown;
    if (l.op === "select") {
      const filas = (datos[tabla] ?? []).filter((f) => l.filtros.every(([c, v]) => !(c in f) || (Array.isArray(v) ? v.includes(f[c]) : f[c] === v)));
      data = limite === null ? filas : filas.slice(0, limite);
    } else {
      data = l.op === "insert" ? null : [{ id: "x" }];
    }
    return Promise.resolve({ data, error: null }).then(ok);
  };
  return q;
};
const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (t: string) => consulta(t), rpc: (n: string, a?: unknown) => rpc(n, a) },
}));

import { reiniciarExtras } from "@/lib/mdesr";
import ProyectoPasos from "./ProyectoPasos";
import Riesgos from "./Riesgos";
import Tratamiento from "./Tratamiento";
import Inspecciones from "./Inspecciones";

const pintar = (ruta: string) => render(
  <MemoryRouter initialEntries={[ruta]}>
    <Routes>
      <Route path="/app/proyectos/:id" element={<ProyectoPasos />} />
      <Route path="/app/proyectos/:id/:paso" element={<ProyectoPasos />} />
      <Route path="/app/inspecciones" element={<Inspecciones />} />
      <Route path="/app/riesgos" element={<Riesgos />} />
      <Route path="/app/tratamiento" element={<Tratamiento />} />
    </Routes>
  </MemoryRouter>,
);

/** Paso marcado como actual en la barra. */
const pasoActual = async () => {
  const barra = await screen.findByRole("navigation", { name: "Pasos del proyecto" });
  return within(barra).getAllByRole("link").find((a) => a.getAttribute("aria-current") === "step")?.getAttribute("aria-label");
};
const irAPaso = async (n: number) => {
  const barra = await screen.findByRole("navigation", { name: "Pasos del proyecto" });
  fireEvent.click(within(barra).getByRole("link", { name: new RegExp(`^Paso ${n}:`) }));
};

describe("Proyecto por pasos", () => {
  beforeEach(() => {
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.prepare", "mdesr.submit"];
    reiniciarDatos();
    reiniciarExtras();
    llamadas.length = 0;
    toast.mockClear();
    rpc.mockReset();
    rpc.mockImplementation((nombre: string) => Promise.resolve(
      nombre === "mdesr_project_people" ? { data: [{ user_id: "u1", full_name: "Consultora Uno" }], error: null } : { data: null, error: null },
    ));
    localStorage.clear();
  });

  it("muestra los seis pasos con su estado y deja ir a cualquiera, en cualquier orden", async () => {
    pintar("/app/proyectos/p1/informe?diagnostico=a1");
    expect(await pasoActual()).toBe("Paso 6: Informe, pendiente");
    const barra = screen.getByRole("navigation", { name: "Pasos del proyecto" });
    await waitFor(() => expect(within(barra).getByRole("link", { name: /^Paso 1: Datos del proyecto y equipo, completo$/ })).toBeInTheDocument());
    expect(within(barra).getByRole("link", { name: /^Paso 2: Inmueble y plano, completo$/ })).toBeInTheDocument();
    expect(within(barra).getByRole("link", { name: /^Paso 4: Riesgos, pendiente$/ })).toBeInTheDocument();
    // Solo un aviso suave: el orden no se impone.
    expect(screen.getByRole("note")).toHaveTextContent(/el orden no es obligatorio/);
    expect(screen.getByText("Diagnóstico Integral de Seguridad")).toBeInTheDocument();

    // Hacia atrás y hacia adelante, sin restricción; el diagnóstico elegido viaja en la liga.
    await irAPaso(4);
    expect(await screen.findByText("Matriz de riesgos")).toBeInTheDocument();
    expect(await pasoActual()).toMatch(/^Paso 4/);
    await irAPaso(2);
    expect(await screen.findByText("Inmuebles y planos del proyecto")).toBeInTheDocument();
    await irAPaso(1);
    expect(await screen.findByText("Fases M-DESR")).toBeInTheDocument();
    await irAPaso(5);
    expect(await screen.findByRole("tab", { name: "Plan de mejora" })).toBeInTheDocument();
    await irAPaso(3);
    expect(await screen.findByRole("tab", { name: "Hallazgos" })).toBeInTheDocument();
  }, 20000);

  it("sin paso en la URL abre el 1; un paso que no existe vuelve al 1", async () => {
    pintar("/app/proyectos/p1/otro");
    expect(await pasoActual()).toMatch(/^Paso 1: Datos del proyecto y equipo/);
  });

  it.each([
    ["/app/inspecciones?diagnostico=a1", /^Paso 3: Diagnóstico/],
    ["/app/riesgos?diagnostico=a1", /^Paso 4: Riesgos/],
    ["/app/tratamiento?diagnostico=a1", /^Paso 5: Tratamiento y seguimiento/],
  ])("la liga vieja %s abre el paso del proyecto", async (ruta, paso) => {
    pintar(ruta);
    await waitFor(async () => expect(await pasoActual()).toMatch(paso));
  });

  it("omitir Riesgos pide motivo, guarda quién y cuándo sin borrar nada y pone las fases 5 y 6 en No aplica", async () => {
    pintar("/app/proyectos/p1/riesgos?diagnostico=a1");
    fireEvent.click(await screen.findByRole("button", { name: /Omitir este paso/ }));
    const dialogo = await screen.findByRole("alertdialog");
    const omitir = within(dialogo).getByRole("button", { name: "Omitir" });
    expect(within(dialogo).getByPlaceholderText("Por ejemplo: Verificación rápida: solo observaciones")).toBeInTheDocument();
    expect(omitir).toBeDisabled();
    fireEvent.change(within(dialogo).getByLabelText("Motivo"), { target: { value: "abc" } });
    expect(omitir).toBeDisabled();
    fireEvent.change(within(dialogo).getByLabelText("Motivo"), { target: { value: MOTIVO_RIESGOS } });
    fireEvent.click(omitir);

    await waitFor(() => expect(llamadas.some((l) => l.tabla === "assessments" && l.op === "update")).toBe(true));
    const cambio = llamadas.find((l) => l.tabla === "assessments" && l.op === "update")!;
    const perfil = (cambio.payload as { integral_profile: Fila }).integral_profile;
    expect(perfil).toMatchObject({ ficha: { responsable: "Consultora" }, omisiones: { riesgos: { motivo: MOTIVO_RIESGOS, por: "u1" } } });
    expect(typeof (perfil.omisiones as { riesgos: { fecha: string } }).riesgos.fecha).toBe("string");
    await waitFor(() => expect(llamadas.filter((l) => l.tabla === "project_phases" && l.op === "update")).toHaveLength(2));
    const fases = llamadas.filter((l) => l.tabla === "project_phases" && l.op === "update");
    expect(fases.map((l) => l.filtros.find(([c]) => c === "phase")?.[1])).toEqual([5, 6]);
    expect(fases[0].payload).toMatchObject({ status: "no_aplica", notes: MOTIVO_RIESGOS });
    // Nada se borra.
    expect(llamadas.some((l) => l.op === "delete")).toBe(false);
  });

  it("no toca una fase ya completada al omitir y guarda el estado anterior de las demás", async () => {
    datos.project_phases.find((f) => f.phase === 5)!.status = "completada";
    datos.project_phases.find((f) => f.phase === 6)!.status = "en_curso";
    datos.project_phases.find((f) => f.phase === 6)!.notes = "Avance de la valoración";
    pintar("/app/proyectos/p1/riesgos?diagnostico=a1");
    fireEvent.click(await screen.findByRole("button", { name: /Omitir este paso/ }));
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.change(within(dialogo).getByLabelText("Motivo"), { target: { value: MOTIVO_RIESGOS } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Omitir" }));
    await waitFor(() => expect(llamadas.filter((l) => l.tabla === "project_phases" && l.op === "update")).toHaveLength(1));
    const fase = llamadas.find((l) => l.tabla === "project_phases" && l.op === "update")!;
    expect(fase.filtros.find(([c]) => c === "phase")?.[1]).toBe(6);
    const perfil = (llamadas.find((l) => l.tabla === "assessments" && l.op === "update")!.payload as { integral_profile: Fila }).integral_profile;
    expect((perfil.omisiones as Fila).riesgos).toMatchObject({ fasesPrevias: { 6: { status: "en_curso", notes: "Avance de la valoración" } } });
  });

  it("con varios diagnósticos en el proyecto, omitir no cambia las fases (son de todo el proyecto)", async () => {
    datos.assessments.push({ ...datos.assessments[0], id: "a2", code: "PRY-2026-001-D02", created_at: "2026-10-01T00:00:00Z" });
    pintar("/app/proyectos/p1/riesgos?diagnostico=a1");
    fireEvent.click(await screen.findByRole("button", { name: /Omitir este paso/ }));
    const dialogo = await screen.findByRole("alertdialog");
    expect(within(dialogo).getByText(/varios diagnósticos/)).toBeInTheDocument();
    fireEvent.change(within(dialogo).getByLabelText("Motivo"), { target: { value: MOTIVO_RIESGOS } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Omitir" }));
    await waitFor(() => expect(llamadas.some((l) => l.tabla === "assessments" && l.op === "update")).toBe(true));
    expect(llamadas.some((l) => l.tabla === "project_phases" && l.op === "update")).toBe(false);
  });

  it("un diagnóstico de otro proyecto en la dirección se cambia por el de este proyecto", async () => {
    datos.assessments.push({ ...datos.assessments[0], id: "b1", project_id: "p2", code: "PRY-2026-002-D01" });
    pintar("/app/proyectos/p1/riesgos?diagnostico=b1");
    expect(await screen.findByText("Ese diagnóstico no es de este proyecto; se abrió el más reciente.")).toBeInTheDocument();
    const barra = screen.getByRole("navigation", { name: "Pasos del proyecto" });
    await waitFor(() => expect(within(barra).getByRole("link", { name: /^Paso 3:/ })).toHaveAttribute("href", "/app/proyectos/p1/diagnostico?diagnostico=a1"));
  });

  it("en el paso 5 con el diagnóstico aprobado explica que el seguimiento sigue abierto", async () => {
    reiniciarDatos("aprobado");
    pintar("/app/proyectos/p1/tratamiento?diagnostico=a1");
    expect(await screen.findByText(/las acciones, los indicadores y las revisiones de seguimiento sí se pueden actualizar/i)).toBeInTheDocument();
    expect(screen.queryByText(/pasos 3 a 5/)).not.toBeInTheDocument();
  });

  it("reactivar quita la omisión y regresa las fases que dejó en No aplica a su estado anterior", async () => {
    reiniciarDatos("borrador", { riesgos: {
      motivo: MOTIVO_RIESGOS, por: "u1", fecha: "2026-12-01T10:00:00Z",
      fasesPrevias: { 5: { status: "en_curso", notes: "Avance" }, 6: { status: "pendiente", notes: null } },
    } });
    pintar("/app/proyectos/p1/riesgos?diagnostico=a1");
    expect(await screen.findByText(`Motivo: ${MOTIVO_RIESGOS}`)).toBeInTheDocument();
    expect(await pasoActual()).toBe("Paso 4: Riesgos, omitido");
    // El contenido sigue abierto para consultar o capturar.
    expect(await screen.findByText("Matriz de riesgos")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reactivar/ }));
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Reactivar" }));

    await waitFor(() => expect(llamadas.some((l) => l.tabla === "assessments" && l.op === "update")).toBe(true));
    const perfil = (llamadas.find((l) => l.tabla === "assessments" && l.op === "update")!.payload as { integral_profile: Fila }).integral_profile;
    expect(perfil.omisiones).toEqual({});
    await waitFor(() => expect(llamadas.filter((l) => l.tabla === "project_phases" && l.op === "update")).toHaveLength(2));
    const fases = llamadas.filter((l) => l.tabla === "project_phases" && l.op === "update");
    expect(fases[0].payload).toEqual({ status: "en_curso", notes: "Avance" });
    expect(fases[1].payload).toEqual({ status: "pendiente", notes: null });
  });

  it("en el paso 3 se omiten partes del diagnóstico y su pestaña lo indica", async () => {
    reiniciarDatos("borrador", { pestel: { motivo: "Fuera del alcance contratado", por: "u1", fecha: "2026-12-01T10:00:00Z" } });
    pintar("/app/proyectos/p1/diagnostico?diagnostico=a1");
    expect(await screen.findByRole("tab", { name: "PESTEL (omitido)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Omitir Percepción/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Omitir Prevención de pérdidas/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Omitir Protección Civil/ })).toBeEnabled();
    expect(screen.getByText("Motivo: Fuera del alcance contratado")).toBeInTheDocument();
  });

  it("con el diagnóstico devuelto explica el candado y ofrece regresarlo a borrador", async () => {
    reiniciarDatos("devuelto");
    pintar("/app/proyectos/p1/riesgos?diagnostico=a1");
    const boton = await screen.findByRole("button", { name: "Abrir corrección (regresa a borrador)" });
    expect(screen.getByRole("button", { name: /Omitir este paso/ })).toBeDisabled();
    expect(screen.getByText(/el diagnóstico debe estar en borrador/)).toBeInTheDocument();
    fireEvent.click(boton);
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Abrir corrección" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("mdesr_transition", expect.objectContaining({ _assessment: "a1", _action: "corregir" })));
  });

  it("sin facultad para regresarlo a borrador, lo dice y liga al Flujo", async () => {
    reiniciarDatos("enviado");
    auth.caps = [];
    pintar("/app/proyectos/p1/tratamiento?diagnostico=a1");
    expect(await screen.findByText(/no puede regresarlo a borrador/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Flujo" })).toHaveAttribute("href", "/app/proyectos/p1/diagnostico?diagnostico=a1&pestana=flujo");
  });

  it("el informe avisa qué no se revisó y por qué", async () => {
    reiniciarDatos("borrador", { tratamiento: { motivo: "Contrato solo de diagnóstico", por: "u1", fecha: "2026-12-01T10:00:00Z" } });
    pintar("/app/proyectos/p1/informe?diagnostico=a1");
    expect(await screen.findByText("No se revisó: Plan de tratamiento de riesgos. Motivo: Contrato solo de diagnóstico.")).toBeInTheDocument();
  });
});
