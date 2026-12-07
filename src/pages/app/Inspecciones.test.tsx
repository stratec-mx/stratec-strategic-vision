// Página /app/inspecciones con un cliente de Supabase simulado.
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
const CODIGOS = ["DIS", "DIS-VUL", "DIS-PP", "DIS-PERC", "DIS-PC", "DIS-G-COM", "DIS-G-REST", "DIS-G-BOD", "DIS-G-PLAZA", "DIS-G-OFI", "DIS-G-CRIT"];
const instrumento = (code: string): Fila => ({ id: `i-${code}`, code, name: `Instrumento ${code}`, active: true });
const version = (code: string): Fila => ({
  id: `v-${code}`, instrument_id: `i-${code}`, version_label: "1.0", published_at: "2026-11-23T00:00:00Z", status: "publicada",
  instruments: { id: `i-${code}`, code, name: `Instrumento ${code}` },
});

let datos: Record<string, Fila[]>;
/** Simula una base sin las columnas del script 15 (site_id, integral_profile). */
let sinColumnas15 = false;
const reiniciarDatos = (estado = "borrador", conBiblioteca = true) => {
  datos = {
    mdesr_project_overview: [{
      id: "p1", code: "PRY-2026-001", name: "Tienda centro", status: "activo", current_phase: 3, sector_module: "empresarial_institucional",
      is_demo: false, client_id: "c1", client_name: "Comercial Uno", start_date: null, target_end_date: null,
    }],
    project_members: [{ id: "m1", project_id: "p1", project_function: "elaborador", user_id: "u1", removed_at: null }],
    assessments: [{
      id: "a1", project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D01", kind: "diagnostico_inicial", previous_assessment_id: null,
      methodology_version_id: "met", risk_scale_version_id: "esc", status: estado, revision_no: 1, revision_started_at: "2026-11-01T00:00:00Z",
      fieldwork_start: "2026-11-10", fieldwork_end: "2026-11-12", summary: null, overall_level: null, validation_basis: null,
      approval_basis: null, closed_at: null, created_by: "u1", created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
      site_id: "s1", integral_profile: { version: 1, giro: "comercio", modulos: ["prevencion_perdidas"], ficha: {}, metodo: {}, perfil: {} },
      findings: [{ count: 2 }], risk_scenarios: [{ count: 0 }], sede: { name: "Sucursal Centro" },
    }],
    methodology_versions: conBiblioteca ? [{ id: "met", label: "M-DESR 1.0", status: "publicada" }] : [],
    risk_scales: conBiblioteca ? [{ id: "rs", code: "MDESR-5X5" }] : [],
    risk_scale_versions: conBiblioteca ? [{ id: "esc", risk_scale_id: "rs", version_label: "1.0", status: "publicada" }] : [],
    risk_scale_levels: [],
    risk_level_bands: [],
    instruments: conBiblioteca ? CODIGOS.map(instrumento) : [],
    instrument_versions: conBiblioteca ? CODIGOS.map(version) : [],
    threat_catalog: [],
    project_study_objects: [{ project_id: "p1", study_object_id: "o1", is_primary: true }],
    study_objects: [{ id: "o1", client_id: "c1", name: "Tienda", object_type: "empresa", sector_module: "empresarial_institucional" }],
    sites: [{ id: "s1", study_object_id: "o1", name: "Sucursal Centro", municipality: "Cuernavaca", state: "Morelos", is_primary: true }],
    assessment_instruments: [{ assessment_id: "a1", instrument_version_id: "v-DIS" }, { assessment_id: "a1", instrument_version_id: "v-DIS-PP" }],
    instrument_sections: [{ id: "sec1", instrument_version_id: "v-DIS", code: "DIS-ACC", title: "Accesos y control", methodology_level: "diagnostico", phase: 3, sort_order: 1 }],
    questions: [{
      id: "q9", instrument_version_id: "v-DIS", section_id: "sec1", code: "DIS-09", answer_type: "si_no_ns", options: null,
      text: "Se controla quién entra y sale (personal, visitantes y proveedores).", help_text: null, is_critical: true,
      requires_evidence: false, sort_order: 9,
    }],
    responses: [],
    findings: [],
  };
};

type Llamada = { tabla: string; op: string; payload?: unknown };
const llamadas: Llamada[] = [];

const consulta = (tabla: string) => {
  const l: Llamada = { tabla, op: "select" };
  const filtros: ((f: Fila) => boolean)[] = [];
  let limite: number | null = null;
  const q: Record<string, unknown> = {};
  let columnasPedidas = "";
  for (const m of ["order", "like", "or", "not"]) q[m] = () => q;
  q.select = (c?: string) => { columnasPedidas = c ?? ""; return q; };
  q.limit = (n: number) => { limite = n; return q; };
  q.eq = (c: string, v: unknown) => { filtros.push((f) => !(c in f) || f[c] === v); return q; };
  q.in = (c: string, v: unknown[]) => { filtros.push((f) => !(c in f) || v.includes(f[c])); return q; };
  q.is = (c: string, v: unknown) => { filtros.push((f) => !(c in f) || f[c] === v); return q; };
  q.insert = (p: unknown) => { l.op = "insert"; l.payload = p; return q; };
  q.update = (p: unknown) => { l.op = "update"; l.payload = p; return q; };
  q.delete = () => { l.op = "delete"; return q; };
  q.then = (ok: (v: unknown) => unknown) => {
    if (l.op !== "select") llamadas.push(l);
    if (sinColumnas15 && tabla === "assessments" && limite === 0 && columnasPedidas.includes("integral_profile")) {
      return Promise.resolve({ data: null, error: { code: "42703", message: "column does not exist" } }).then(ok);
    }
    let data: unknown;
    if (l.op === "select") {
      const filas = (datos[tabla] ?? []).filter((f) => filtros.every((fn) => fn(f)));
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

import { AYUDAS, MENSAJE_FALTA_15, reiniciarExtras } from "@/lib/mdesr";
import Inspecciones from "./Inspecciones";
import ProyectoPasos from "./ProyectoPasos";

const pintar = (ruta = "/app/inspecciones") => render(
  <MemoryRouter initialEntries={[ruta]}>
    <Routes>
      <Route path="/app/inspecciones" element={<Inspecciones />} />
      {/* Con ?diagnostico= la página abre el paso del proyecto. */}
      <Route path="/app/proyectos/:id/:paso" element={<ProyectoPasos />} />
    </Routes>
  </MemoryRouter>,
);

describe("Inspecciones y diagnósticos", () => {
  beforeEach(() => {
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.prepare", "mdesr.submit"];
    reiniciarDatos();
    reiniciarExtras();
    sinColumnas15 = false;
    llamadas.length = 0;
    toast.mockClear();
    rpc.mockReset();
    rpc.mockImplementation((nombre: string) => Promise.resolve(
      nombre === "mdesr_project_people" ? { data: [{ user_id: "u1", full_name: "Consultora Uno" }], error: null } : { data: null, error: null },
    ));
  });

  it("lista los diagnósticos con sede, giro, módulos, hallazgos y estado", async () => {
    pintar();
    const fila = (await screen.findByRole("button", { name: "PRY-2026-001-D01" })).closest("tr")!;
    const celdas = within(fila);
    expect(celdas.getByText("PRY-2026-001 · Tienda centro")).toBeInTheDocument();
    expect(celdas.getByText("Comercial Uno")).toBeInTheDocument();
    expect(celdas.getByText("Sucursal Centro")).toBeInTheDocument();
    expect(celdas.getByText("Pequeño negocio o retail")).toBeInTheDocument();
    expect(celdas.getByText("Análisis de prevención de pérdidas")).toBeInTheDocument();
    expect(celdas.getByText("2")).toBeInTheDocument();
    expect(celdas.getByText("Borrador")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Nuevo diagnóstico/ })).toBeInTheDocument();
  });

  it("crea el diagnóstico con los instrumentos del tronco, los módulos sugeridos y el giro", async () => {
    pintar();
    fireEvent.click(await screen.findByRole("button", { name: /Nuevo diagnóstico/ }));
    // Un solo proyecto disponible: queda elegido y muestra el folio siguiente.
    expect(await screen.findByText("PRY-2026-001-D02")).toBeInTheDocument();
    await elegir("Giro", "Restaurante u hotel");
    fireEvent.click(screen.getByRole("button", { name: /Crear diagnóstico/ }));

    await waitFor(() => expect(llamadas.some((l) => l.tabla === "assessment_instruments")).toBe(true));
    const alta = llamadas.find((l) => l.tabla === "assessments" && l.op === "insert")!;
    expect(alta.payload).toMatchObject({
      project_id: "p1", study_object_id: "o1", code: "PRY-2026-001-D02", kind: "diagnostico_inicial",
      methodology_version_id: "met", risk_scale_version_id: "esc", site_id: "s1",
      integral_profile: { giro: "restaurante_hotel", modulos: ["vulnerabilidades_controles", "prevencion_perdidas", "proteccion_civil"] },
    });
    const ai = llamadas.find((l) => l.tabla === "assessment_instruments")!.payload as Fila[];
    expect(ai.map((x) => x.instrument_version_id).sort()).toEqual(
      ["v-DIS", "v-DIS-G-REST", "v-DIS-PC", "v-DIS-PP", "v-DIS-VUL"].sort());
    expect(ai.every((x) => x.assessment_id === (alta.payload as Fila).id)).toBe(true);
  });

  it("explica en la Ficha qué va en Turnos y en los demás datos del perfil", async () => {
    pintar("/app/inspecciones?diagnostico=a1");
    const turnos = await screen.findByLabelText("Turnos");
    const campo = turnos.closest("div")!;
    expect(within(campo).getByText(AYUDAS.perfil.turnos)).toBeInTheDocument();
    expect(screen.getByText(AYUDAS.perfil.aforo)).toBeInTheDocument();
    expect(screen.getByText(AYUDAS.ficha.circulacion)).toBeInTheDocument();
  });

  it("explica el tipo de dato y el módulo de origen al capturar un hallazgo", async () => {
    pintar("/app/inspecciones?diagnostico=a1");
    fireEvent.click(await screen.findByRole("tab", { name: "Hallazgos" }));
    fireEvent.click(await screen.findByRole("button", { name: /Agregar hallazgo/ }));
    expect(await screen.findByText(AYUDAS.hallazgo.tipo_dato)).toBeInTheDocument();
    expect(screen.getByText(AYUDAS.hallazgo.modulo_origen)).toBeInTheDocument();
  });

  it("sin las columnas del script 15 mantiene la ayuda junto al aviso en el hallazgo", async () => {
    sinColumnas15 = true;
    pintar("/app/inspecciones?diagnostico=a1");
    fireEvent.click(await screen.findByRole("tab", { name: "Hallazgos" }));
    fireEvent.click(await screen.findByRole("button", { name: /Agregar hallazgo/ }));
    for (const ayuda of [AYUDAS.hallazgo.tipo_dato, AYUDAS.hallazgo.modulo_origen]) {
      const parrafo = await screen.findByText((_c, el) => el?.tagName === "P" && !!el.textContent?.includes(ayuda));
      expect(parrafo).toHaveTextContent("Requiere el script 15");
    }
  });

  it("une la ayuda con su campo para el lector de pantalla", async () => {
    pintar("/app/inspecciones?diagnostico=a1");
    const turnos = await screen.findByLabelText("Turnos");
    expect(turnos).toHaveAccessibleDescription(AYUDAS.perfil.turnos);
    expect(screen.getByRole("combobox", { name: "Nivel de circulación" })).toHaveAccessibleDescription(AYUDAS.ficha.circulacion);
  });

  it("en borrador ofrece agregar hallazgos", async () => {
    pintar("/app/inspecciones?diagnostico=a1");
    fireEvent.click(await screen.findByRole("tab", { name: "Hallazgos" }));
    expect(await screen.findByRole("button", { name: /Agregar hallazgo/ })).toBeInTheDocument();
  });

  it("con el diagnóstico enviado muestra el candado y oculta «Agregar hallazgo»", async () => {
    reiniciarDatos("enviado");
    pintar("/app/inspecciones?diagnostico=a1");
    fireEvent.click(await screen.findByRole("tab", { name: "Hallazgos" }));
    expect(screen.getByText(/para cambiarlo hay que reabrirlo/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Agregar hallazgo/ })).not.toBeInTheDocument();
  });

  it("muestra en el toast el error en español que devuelve la base al enviar", async () => {
    rpc.mockImplementation((nombre: string) => Promise.resolve(nombre === "mdesr_transition"
      ? { data: null, error: { code: "P0001", message: "Faltan respuestas en el cuestionario del diagnóstico." } }
      : { data: null, error: null }));
    pintar("/app/inspecciones?diagnostico=a1");
    fireEvent.click(await screen.findByRole("tab", { name: "Flujo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Enviar a revisión" }));
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Enviar a revisión" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({
      title: "Faltan respuestas en el cuestionario del diagnóstico.", variant: "destructive",
    })));
    expect(rpc).toHaveBeenCalledWith("mdesr_transition", expect.objectContaining({ _assessment: "a1", _action: "enviar" }));
  });

  it("guarda la respuesta sola y pide el hallazgo de una pregunta crítica contestada «No»", async () => {
    pintar("/app/inspecciones?diagnostico=a1");
    fireEvent.click(await screen.findByRole("tab", { name: "Cuestionario" }));
    const grupo = await screen.findByRole("group", { name: "Respuesta DIS-09" });
    fireEvent.click(within(grupo).getByRole("button", { name: "No" }));
    expect(screen.getByText(/Pregunta crítica contestada «No»/)).toBeInTheDocument();
    await waitFor(() => expect(llamadas.some((l) => l.tabla === "responses" && l.op === "insert")).toBe(true), { timeout: 3000 });
    const alta = llamadas.find((l) => l.tabla === "responses")!;
    expect(alta.payload).toMatchObject({ assessment_id: "a1", question_id: "q9", area_id: null, answer_value: "no", not_applicable: false });
    expect(screen.getByRole("button", { name: "Crear hallazgo" })).toBeInTheDocument();
  });

  it("sin la biblioteca del script 15 avisa y no ofrece el alta", async () => {
    reiniciarDatos("borrador", false);
    pintar();
    expect(await screen.findByText(MENSAJE_FALTA_15)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Nuevo diagnóstico/ })).not.toBeInTheDocument();
  });

  it("sin proyectos explica que primero hay que crear uno", async () => {
    datos.mdesr_project_overview = [];
    datos.assessments = [];
    pintar();
    expect(await screen.findByText(/Primero crea un proyecto/)).toBeInTheDocument();
  });
});
