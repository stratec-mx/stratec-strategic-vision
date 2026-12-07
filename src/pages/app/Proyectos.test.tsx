// Página /app/proyectos con un cliente de Supabase simulado.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// jsdom no trae ResizeObserver y las casillas de Radix lo usan.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
/**
 * Elige una opción de un Select de Radix. jsdom no abre su lista, pero Radix
 * deja junto al botón un <select> nativo oculto que sí atiende el cambio.
 */
const elegir = async (etiqueta: string, opcion: string) => {
  const boton = screen.getByLabelText(etiqueta);
  const nativo = boton.parentElement!.querySelector("select")!;
  await waitFor(() => expect(within(nativo).getByText(opcion, { ignore: false })).toBeTruthy());
  const valor = [...nativo.options].find((o) => o.textContent === opcion)!.value;
  fireEvent.change(nativo, { target: { value: valor } });
};

type Sesion = { roles: string[]; caps: string[]; user: { id: string } };
const auth: Sesion = { roles: ["admin"], caps: ["admin.reassign_clients_projects"], user: { id: "u-admin" } };
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ roles: auth.roles, user: auth.user, hasCapability: (c: string) => auth.caps.includes(c) }),
}));
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

const proyectos = [
  {
    id: "p1", code: "PRY-2026-001", name: "Diagnóstico planta Jiutepec", client_id: "c1", sector_module: "empresarial_institucional",
    objective: "Conocer los riesgos", scope: null, status: "activo", current_phase: 3, requires_independence: true,
    start_date: "2026-11-01", target_end_date: "2026-11-20", closed_at: null, owner_id: "u-admin", is_demo: false,
    created_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-01T00:00:00Z",
  },
  {
    id: "p2", code: "PRY-2026-002", name: "Residencia Lomas", client_id: "c2", sector_module: "residencial",
    objective: null, scope: null, status: "cerrado", current_phase: 8, requires_independence: true,
    start_date: null, target_end_date: null, closed_at: "2026-10-01T00:00:00Z", owner_id: null, is_demo: false,
    created_at: "2026-10-01T00:00:00Z", updated_at: "2026-10-01T00:00:00Z",
  },
];
const fases = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
  project_id: "p1", phase: n, status: n <= 2 ? "completada" : n === 3 ? "en_curso" : "pendiente", started_at: null,
  completed_at: n === 1 ? "2026-11-05T18:00:00Z" : null, completed_by: n === 1 ? "u-cons" : null, notes: null,
  assigned_to: n === 3 ? "u-cons" : null,
}));
const miembros = [{ id: "m1", project_id: "p1", user_id: "u-cons", project_function: "consultor_validador", assigned_at: "2026-11-01T00:00:00Z", reason: "Inicio" }];

let errorProyectos: { code: string; message: string } | null = null;
let falta13 = false;
let falta16 = false;
const llamadas: { tabla: string; op: string; valor?: unknown; filtros: unknown[] }[] = [];
const rpc = vi.fn();

/** Consulta encadenable: registra insert/update y resuelve con los datos de cada tabla. */
const consulta = (tabla: string) => {
  const datos: Record<string, unknown[]> = {
    projects: proyectos,
    mdesr_project_overview: [{ id: "p1", client_name: "Industrias Acme" }, { id: "p2", client_name: "Familia Pérez" }],
    project_phases: fases,
    project_members: miembros,
    project_log_entries: [{ id: 1, entry_type: "nota", occurred_at: "2026-11-02T00:00:00Z", summary: "Visita inicial", author_id: "u-cons" }],
    clients: [{ id: "c1", name: "Industrias Acme" }, { id: "c2", name: "Familia Pérez" }],
    profiles: [{ id: "u-admin", full_name: "Admin Uno", email: null }, { id: "u-cons", full_name: "Consultora Dos", email: null }],
    user_roles: [{ user_id: "u-admin", role: "admin" }, { user_id: "u-cons", role: "consultant" }],
  };
  const registro = { tabla, op: "select", valor: undefined as unknown, filtros: [] as unknown[], columnas: "" };
  const q: Record<string, unknown> = {};
  for (const m of ["order", "limit", "is"]) q[m] = () => q;
  q.select = (c?: string) => { if (registro.op === "select") registro.columnas = c ?? ""; return q; };
  q.eq = (...a: unknown[]) => { registro.filtros.push(a); return q; };
  q.insert = (v: unknown) => { registro.op = "insert"; registro.valor = v; llamadas.push(registro); return q; };
  q.update = (v: unknown) => { registro.op = "update"; registro.valor = v; llamadas.push(registro); return q; };
  q.then = (ok: (v: unknown) => unknown) => {
    const sin16 = falta16 && tabla === "project_phases" && registro.op === "select" && registro.columnas.includes("assigned_to");
    const error = tabla === "projects" && registro.op === "select" ? errorProyectos
      : sin16 ? { code: "42703", message: "column project_phases.assigned_to does not exist" } : null;
    const data = registro.op === "select" ? (error ? null : datos[tabla]) : [{ id: "x", phase: 1 }];
    return Promise.resolve({ data, error }).then(ok);
  };
  return q;
};
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (t: string) => consulta(t), rpc: (...a: unknown[]) => rpc(...a) } }));

import Proyectos, { ProyectoDetalle } from "./Proyectos";

const pintar = (ruta = "/app/proyectos") => render(
  <MemoryRouter initialEntries={[ruta]}>
    <Routes>
      <Route path="/app/proyectos" element={<Proyectos />} />
      <Route path="/app/proyectos/:id" element={<ProyectoDetalle />} />
    </Routes>
  </MemoryRouter>,
);

describe("Proyectos", () => {
  beforeEach(() => {
    auth.roles = ["admin"];
    auth.caps = ["admin.reassign_clients_projects"];
    auth.user = { id: "u-admin" };
    errorProyectos = null;
    falta13 = false;
    falta16 = false;
    llamadas.length = 0;
    toast.mockClear();
    rpc.mockReset();
    rpc.mockImplementation((nombre: string) => {
      if (falta13 && (nombre === "mdesr_project_people" || nombre === "mdesr_next_project_code")) {
        return Promise.resolve({ data: null, error: { code: "PGRST202", message: "no existe" } });
      }
      if (nombre === "mdesr_project_people") {
        return Promise.resolve({ data: [{ user_id: "u-admin", full_name: "Admin Uno" }, { user_id: "u-cons", full_name: "Consultora Dos" }], error: null });
      }
      if (nombre === "mdesr_next_project_code") return Promise.resolve({ data: "PRY-2026-003", error: null });
      return Promise.resolve({ data: null, error: null });
    });
  });

  it("lista los abiertos con etapa, cliente, responsable, avance y entrega", async () => {
    pintar();
    const fila = (await screen.findByText("Diagnóstico planta Jiutepec")).closest("tr")!;
    const celdas = within(fila);
    expect(celdas.getByText("Industrias Acme")).toBeInTheDocument();
    expect(celdas.getByText("3. Diagnóstico situacional")).toBeInTheDocument();
    expect(celdas.getByText("Admin Uno")).toBeInTheDocument();
    expect(celdas.getByText("Valida: Consultora Dos")).toBeInTheDocument();
    expect(celdas.getByText("25%")).toBeInTheDocument();
    expect(celdas.getByText("Vencida")).toBeInTheDocument();
    // El cerrado no sale con el filtro "Abiertos".
    expect(screen.queryByText("Residencia Lomas")).not.toBeInTheDocument();
  });

  it("filtra por texto y estado", async () => {
    pintar();
    await screen.findByText("Diagnóstico planta Jiutepec");
    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "pérez" } });
    expect(screen.getByText("Ningún proyecto coincide con los filtros.")).toBeInTheDocument();
  });

  it("un Analista no ve el botón de alta", async () => {
    auth.roles = ["analyst"];
    auth.caps = [];
    pintar();
    await screen.findByText("Diagnóstico planta Jiutepec");
    expect(screen.queryByRole("button", { name: /Nuevo proyecto/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Solo ves los proyectos a los que estás asignado/)).toBeInTheDocument();
  });

  it("con el 16, al Consultor se le explica que ve los proyectos de sus clientes asignados", async () => {
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.validate"];
    auth.user = { id: "u-otro" };
    pintar();
    await screen.findByText("Diagnóstico planta Jiutepec");
    expect(screen.getByText(/clientes que te asignó el Administrador/)).toBeInTheDocument();
    expect(screen.queryByText(/Ves todos los proyectos/)).not.toBeInTheDocument();
  });

  it("con el 16, el Consultor ve sus clientes (solo lectura) con cuántos proyectos tiene cada uno", async () => {
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.validate"];
    auth.user = { id: "u-otro" };
    pintar();
    const tabla = (await screen.findByRole("heading", { name: "Clientes que revisas" })).closest("section")!;
    const fila = (await within(tabla).findByText("Familia Pérez")).closest("tr")!;
    fireEvent.click(within(fila).getByRole("button", { name: "1 proyecto" }));
    // Lleva al proyecto del cliente aunque esté cerrado.
    expect(await screen.findByText("Residencia Lomas")).toBeInTheDocument();
    expect(screen.getByLabelText("Buscar")).toHaveValue("Familia Pérez");
  });

  it("sin el 16 el Consultor no tiene la lista de clientes y el alta no promete la regla nueva", async () => {
    falta16 = true;
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.validate"];
    auth.user = { id: "u-otro" };
    pintar();
    await screen.findByText("Diagnóstico planta Jiutepec");
    expect(screen.queryByRole("heading", { name: "Clientes que revisas" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Nuevo proyecto/ }));
    await screen.findByLabelText("Folio");
    expect(screen.queryByText(/Como Consultor ves los clientes que el Administrador te asigna/)).not.toBeInTheDocument();
  });

  it("el Administrador no ve la lista de clientes del Consultor", async () => {
    pintar();
    await screen.findByText("Diagnóstico planta Jiutepec");
    expect(screen.queryByRole("heading", { name: "Clientes que revisas" })).not.toBeInTheDocument();
  });

  it("da de alta con el folio de la base y sin .select()", async () => {
    pintar();
    await screen.findByText("Diagnóstico planta Jiutepec");
    fireEvent.click(screen.getByRole("button", { name: /Nuevo proyecto/ }));
    await waitFor(() => expect(screen.getByLabelText("Folio")).toHaveValue("PRY-2026-003"));
    fireEvent.change(screen.getByLabelText("Nombre del proyecto"), { target: { value: "Festival 2027" } });
    // Sin cliente ni módulo, no se envía.
    fireEvent.click(screen.getByRole("button", { name: "Dar de alta" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Elige el cliente." })));
    expect(llamadas.filter((l) => l.op === "insert")).toHaveLength(0);
  });

  it("da de alta con id propio, cliente y módulo", async () => {
    pintar();
    await screen.findByText("Diagnóstico planta Jiutepec");
    fireEvent.click(screen.getByRole("button", { name: /Nuevo proyecto/ }));
    await waitFor(() => expect(screen.getByLabelText("Folio")).toHaveValue("PRY-2026-003"));
    fireEvent.change(screen.getByLabelText("Nombre del proyecto"), { target: { value: "Festival 2027" } });
    await elegir("Cliente", "Familia Pérez");
    await elegir("Módulo sectorial", "Eventos masivos");
    fireEvent.change(screen.getByLabelText("Fecha de entrega"), { target: { value: "2027-03-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Dar de alta" }));
    await waitFor(() => expect(llamadas.find((l) => l.op === "insert" && l.tabla === "projects")).toBeTruthy());
    const fila = llamadas.find((l) => l.op === "insert" && l.tabla === "projects")!.valor as Record<string, unknown>;
    expect(fila).toMatchObject({
      code: "PRY-2026-003", name: "Festival 2027", client_id: "c2", sector_module: "eventos_masivos", status: "propuesta",
      current_phase: 1, target_end_date: "2027-03-01", owner_id: "u-admin", is_demo: false,
    });
    expect(fila.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("edita sin tocar la marca de demostración", async () => {
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    fireEvent.click(screen.getByRole("button", { name: /Editar/ }));
    fireEvent.change(await screen.findByLabelText("Nombre del proyecto"), { target: { value: "Diagnóstico planta Civac" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(llamadas.find((l) => l.op === "update" && l.tabla === "projects")).toBeTruthy());
    const cambio = llamadas.find((l) => l.op === "update" && l.tabla === "projects")!;
    expect(cambio.valor).toMatchObject({ name: "Diagnóstico planta Civac", client_id: "c1", owner_id: "u-admin" });
    expect(cambio.valor).not.toHaveProperty("is_demo");
    expect(cambio.filtros).toEqual([["id", "p1"]]);
  });

  it("sin el script 13 propone el folio con los proyectos que ve", async () => {
    falta13 = true;
    pintar();
    await screen.findByText("Diagnóstico planta Jiutepec");
    fireEvent.click(screen.getByRole("button", { name: /Nuevo proyecto/ }));
    await waitFor(() => expect(String((screen.getByLabelText("Folio") as HTMLInputElement).value)).toMatch(/^PRY-\d{4}-\d{3}$/));
    expect(rpc).toHaveBeenCalledWith("mdesr_next_project_code");
  });

  it("avisa si falta el script 10", async () => {
    errorProyectos = { code: "PGRST205", message: "no existe" };
    pintar();
    expect(await screen.findByText(/Falta ejecutar supabase\/setup\/propuestas\/10-m-desr-modelo.sql/)).toBeInTheDocument();
  });

  it("el detalle muestra fases, equipo y bitácora", async () => {
    pintar("/app/proyectos/p1");
    expect(await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" })).toBeInTheDocument();
    expect(screen.getByText("Visita inicial")).toBeInTheDocument();
    expect(screen.getByText("Consultor validador · desde 1 nov 2026")).toBeInTheDocument();
    // El admin con el 13 marca fases.
    expect(screen.getByLabelText("Estado de la fase 3")).toBeInTheDocument();
  });

  it("el admin sin el 13 no puede marcar fases y se le explica", async () => {
    falta13 = true;
    falta16 = true;
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    expect(screen.queryByLabelText("Estado de la fase 3")).not.toBeInTheDocument();
    expect(screen.getByText(/13-proyectos-panel.sql/)).toBeInTheDocument();
  });

  it("da de baja a una persona solo con motivo, por la función de la base", async () => {
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    fireEvent.click(screen.getByRole("button", { name: /Dar de baja a Consultora Dos/ }));
    const dialogo = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Dar de baja" }));
    expect(rpc).not.toHaveBeenCalledWith("mdesr_unassign_member", expect.anything());
    fireEvent.change(within(dialogo).getByLabelText("Motivo"), { target: { value: "Cambio de equipo" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Dar de baja" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("mdesr_unassign_member", {
      _project: "p1", _user: "u-cons", _function: "consultor_validador", _reason: "Cambio de equipo",
    }));
  });

  it("un miembro sin facultad de reasignar no ve los controles del equipo", async () => {
    auth.roles = ["analyst"];
    auth.caps = ["mdesr.prepare"];
    auth.user = { id: "u-ana" };
    falta16 = true;
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    expect(screen.queryByRole("button", { name: /Dar de baja/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Editar/ })).not.toBeInTheDocument();
    expect(screen.getByText("Marcan las fases el elaborador y el consultor validador del proyecto.")).toBeInTheDocument();
  });

  it("agrega una nota a la bitácora con el autor", async () => {
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    fireEvent.change(screen.getByLabelText("Nota para la bitácora"), { target: { value: "Se reprogramó la visita" } });
    fireEvent.click(screen.getByRole("button", { name: "Agregar" }));
    await waitFor(() => expect(llamadas.find((l) => l.op === "insert" && l.tabla === "project_log_entries")?.valor).toEqual({
      project_id: "p1", entry_type: "nota", summary: "Se reprogramó la visita", author_id: "u-admin",
    }));
  });

  it("con el 16, el Consultor que no es del equipo (cliente asignado) ve el estado y el responsable de las fases", async () => {
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.validate"];
    auth.user = { id: "u-otro" };
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    expect(screen.getByLabelText("Estado de la fase 3")).toBeInTheDocument();
    expect(screen.getByLabelText("Responsable de la fase 3")).toHaveTextContent("Consultora Dos");
    expect(screen.getByLabelText("Responsable de la fase 4")).toHaveTextContent("Sin asignar");
    expect(screen.getByText(/Completada el 5 nov 2026 por Consultora Dos/)).toBeInTheDocument();
    // Regla C-1 del 16: si la RLS le muestra el proyecto (cliente asignado o
    // único Consultor), lee y escribe la bitácora aunque no sea del equipo.
    expect(screen.getByLabelText("Nota para la bitácora")).toBeInTheDocument();
  });

  it("sin el 16, el Consultor que no es del equipo no ve la bitácora", async () => {
    falta16 = true;
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.validate"];
    auth.user = { id: "u-otro" };
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    expect(screen.queryByLabelText("Nota para la bitácora")).not.toBeInTheDocument();
  });

  it("con el 16, el Consultor que no es del equipo (cliente asignado) cambia el responsable de una fase", async () => {
    const proto = Element.prototype as unknown as Record<string, unknown>;
    proto.hasPointerCapture = () => false;
    proto.releasePointerCapture = () => {};
    proto.scrollIntoView = () => {};
    auth.roles = ["consultant"];
    auth.caps = ["mdesr.validate"];
    auth.user = { id: "u-otro" };
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    const abrir = (etiqueta: string) =>
      fireEvent.keyDown(screen.getByLabelText(etiqueta), { key: "Enter" });

    abrir("Responsable de la fase 4");
    fireEvent.click(await screen.findByRole("option", { name: "Consultora Dos" }));
    await waitFor(() => expect(llamadas.find((l) => l.op === "update" && l.tabla === "project_phases")).toBeTruthy());
    const asignar = llamadas.find((l) => l.op === "update" && l.tabla === "project_phases")!;
    expect(asignar.valor).toEqual({ assigned_to: "u-cons" });
    expect(asignar.filtros).toEqual([["project_id", "p1"], ["phase", 4]]);

    llamadas.length = 0;
    abrir("Responsable de la fase 3");
    fireEvent.click(await screen.findByRole("option", { name: "Sin asignar" }));
    await waitFor(() => expect(llamadas.find((l) => l.op === "update" && l.tabla === "project_phases")).toBeTruthy());
    const quitar = llamadas.find((l) => l.op === "update" && l.tabla === "project_phases")!;
    expect(quitar.valor).toEqual({ assigned_to: null });
    expect(quitar.filtros).toEqual([["project_id", "p1"], ["phase", 3]]);
  });

  it("sin el 16 no hay selector de responsable ni error a la vista", async () => {
    falta16 = true;
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    expect(screen.getByLabelText("Estado de la fase 3")).toBeInTheDocument();
    expect(screen.queryByLabelText("Responsable de la fase 3")).not.toBeInTheDocument();
    expect(screen.queryByText(/Responsable: /)).not.toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
  });

  it("un miembro sin función de fases ve quién es responsable de cada una", async () => {
    auth.roles = ["analyst"];
    auth.caps = ["mdesr.review"];
    auth.user = { id: "u-ana" };
    pintar("/app/proyectos/p1");
    await screen.findByRole("heading", { name: "Diagnóstico planta Jiutepec" });
    expect(screen.queryByLabelText("Estado de la fase 3")).not.toBeInTheDocument();
    expect(screen.getAllByText("Responsable: Consultora Dos")).toHaveLength(1);
    expect(screen.getAllByText("Responsable: Sin asignar")).toHaveLength(7);
  });

  it("si no se ve el cliente lo dice en lugar de dejarlo vacío", async () => {
    proyectos.push({ ...proyectos[0], id: "p3", code: "PRY-2026-003", name: "Proyecto de otro", client_id: "c9" });
    try {
      pintar();
      const fila = (await screen.findByText("Proyecto de otro")).closest("tr")!;
      expect(within(fila).getByText("Cliente no visible")).toBeInTheDocument();
    } finally {
      proyectos.pop();
    }
  });

  it("un proyecto que no se puede ver lo dice", async () => {
    pintar("/app/proyectos/otro");
    expect(await screen.findByText("No existe ese proyecto o no estás asignado a él.")).toBeInTheDocument();
  });
});
