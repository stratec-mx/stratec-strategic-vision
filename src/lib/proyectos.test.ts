import { describe, expect, it } from "vitest";
import {
  FILTROS_INICIALES, aFila, avance, entregaVencida, errorProyecto, fechaCorta, filtrar, folioSugerido, funcionesDe,
  nombreFase, puedeAsignar, puedeCrear, puedeEditar, puedeMarcarFases, validar,
  type Formulario, type Proyecto,
} from "./proyectos";

const base: Proyecto = {
  id: "p1", code: "PRY-2026-001", name: "Diagnóstico planta", client_id: "c1", sector_module: "empresarial_institucional",
  objective: null, scope: null, status: "activo", current_phase: 3, requires_independence: true, start_date: null,
  target_end_date: "2026-12-10", closed_at: null, owner_id: "u1", is_demo: false, created_at: "", updated_at: "",
};
const sesion = (roles: string[], caps: string[] = []) => ({ roles, hasCapability: (c: string) => caps.includes(c) });

describe("proyectos", () => {
  it("nombra las 8 fases del catálogo C-01", () => {
    expect(nombreFase(1)).toBe("Caracterización");
    expect(nombreFase(8)).toBe("Seguimiento");
    expect(nombreFase(9)).toBe("Fase 9");
  });

  it("calcula el avance con completadas y no aplica entre 8", () => {
    expect(avance([])).toBe(0);
    expect(avance([{ status: "completada" }, { status: "no_aplica" }, { status: "en_curso" }, { status: "pendiente" }])).toBe(25);
    expect(avance(Array(8).fill({ status: "completada" }))).toBe(100);
  });

  it("marca la entrega vencida solo en proyectos abiertos", () => {
    expect(entregaVencida(base, "2026-12-11")).toBe(true);
    expect(entregaVencida(base, "2026-12-10")).toBe(false);
    expect(entregaVencida({ ...base, status: "cerrado" }, "2027-01-01")).toBe(false);
    expect(entregaVencida({ ...base, target_end_date: null }, "2027-01-01")).toBe(false);
  });

  it("muestra la fecha sin moverla por la zona horaria", () => {
    expect(fechaCorta("2026-12-01")).toMatch(/1 dic/);
    expect(fechaCorta(null)).toBe("—");
  });

  it("sugiere el siguiente folio del año", () => {
    expect(folioSugerido([], 2026)).toBe("PRY-2026-001");
    expect(folioSugerido(["PRY-2026-001", "PRY-2026-009", "PRY-2025-050", "OTRO"], 2026)).toBe("PRY-2026-010");
  });

  it("filtra por estado, demostración y texto", () => {
    const filas = [
      { ...base, cliente: "Acme" },
      { ...base, id: "p2", code: "PRY-2026-002", status: "cerrado", cliente: "Beta" },
      { ...base, id: "p3", code: "PRY-2026-003", is_demo: true, cliente: "Demo" },
    ];
    expect(filtrar(filas, FILTROS_INICIALES).map((p) => p.id)).toEqual(["p1"]);
    expect(filtrar(filas, { ...FILTROS_INICIALES, estado: "todos", demo: true }).map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
    expect(filtrar(filas, { ...FILTROS_INICIALES, estado: "cerrado" }).map((p) => p.id)).toEqual(["p2"]);
    expect(filtrar(filas, { ...FILTROS_INICIALES, estado: "todos", texto: "beta" }).map((p) => p.id)).toEqual(["p2"]);
  });

  it("repite los permisos de la RLS", () => {
    expect(puedeCrear(sesion(["admin"]))).toBe(true);
    expect(puedeCrear(sesion(["consultant"]))).toBe(true);
    expect(puedeCrear(sesion(["analyst"]))).toBe(false);
    expect(puedeEditar(sesion(["analyst"]), ["elaborador"])).toBe(false);
    expect(puedeEditar(sesion(["consultant"]), ["consultor_validador"])).toBe(true);
    expect(puedeEditar(sesion(["admin"]), [])).toBe(true);
    expect(puedeMarcarFases(sesion(["analyst"]), ["elaborador"], false)).toBe(true);
    expect(puedeMarcarFases(sesion(["admin"]), [], false)).toBe(false);
    expect(puedeMarcarFases(sesion(["admin"]), [], true)).toBe(true);
    expect(puedeAsignar(sesion(["consultant"], ["mdesr.validate"]))).toBe(false);
    expect(puedeAsignar(sesion(["admin"], ["admin.reassign_clients_projects"]))).toBe(true);
  });

  it("toma solo las funciones de la persona en ese proyecto", () => {
    const m = [
      { id: "a", project_id: "p1", user_id: "u1", project_function: "elaborador", assigned_at: "", reason: null },
      { id: "b", project_id: "p2", user_id: "u1", project_function: "consultor_validador", assigned_at: "", reason: null },
    ];
    expect(funcionesDe(m, "p1", "u1")).toEqual(["elaborador"]);
    expect(funcionesDe(m, "p1", undefined)).toEqual([]);
  });

  it("valida el formulario y limpia la fila", () => {
    const f: Formulario = {
      code: "PRY-2026-001", name: "Planta", client_id: "c1", sector_module: "residencial", status: "propuesta",
      current_phase: 1, start_date: "2026-12-01", target_end_date: "2026-11-01", objective: " ", scope: "", owner_id: null,
      requires_independence: true, is_demo: false,
    };
    expect(validar(f)).toMatch(/anterior al inicio/);
    expect(validar({ ...f, target_end_date: "" })).toBeNull();
    expect(validar({ ...f, code: "x" })).toMatch(/folio/);
    expect(validar({ ...f, client_id: "" })).toMatch(/cliente/);
    expect(aFila({ ...f, target_end_date: "" })).toMatchObject({ objective: null, scope: null, target_end_date: null });
  });

  it("traduce los errores de la base", () => {
    expect(errorProyecto({ code: "23505" }, "x")).toMatch(/folio/);
    expect(errorProyecto({ code: "42501" }, "x")).toMatch(/permiso/);
    expect(errorProyecto({ code: "P0001", message: "La persona no tiene la facultad que requiere la función revisor." }, "x")).toMatch(/Facultades/);
    expect(errorProyecto({ code: "PGRST205" }, "x")).toMatch(/10-m-desr-modelo/);
  });
});
