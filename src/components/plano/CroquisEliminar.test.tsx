import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { agregarAbertura, agregarMuro, nivelVacio, type Croquis, type Nivel, type P } from "@/lib/plano/croquis";

const avisos = vi.hoisted(() => [] as { texto: string; deshacer?: () => void }[]);
vi.mock("sonner", () => ({
  toast: (texto: string, o?: { action?: { onClick: () => void } }) => avisos.push({ texto, deshacer: o?.action?.onClick }),
}));

import { CroquisEditor } from "./CroquisEditor";
import { AYUDA_ELIMINAR } from "./BotonEliminar";

function cuartoConVentana(): Nivel {
  const pts: P[] = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 10 }, { x: 0, y: 10 }];
  let n = nivelVacio("Planta baja");
  for (let i = 0; i < pts.length; i++) n = agregarMuro(n, pts[i], pts[(i + 1) % pts.length]);
  const abajo = n.muros.find((m) => {
    const a = n.vertices.find((v) => v.id === m.a)!;
    const b = n.vertices.find((v) => v.id === m.b)!;
    return a.y === 0 && b.y === 0;
  })!;
  return agregarAbertura(n, abajo.id, 0.5, "ventana"); // en (20, 0)
}

function montar() {
  const cambios: Croquis[] = [];
  const { container } = render(<CroquisEditor croquis={{ niveles: [cuartoConVentana()] }} onChange={(c) => cambios.push(c)} />);
  const [vx, vy, vw] = container.querySelector("svg[role=application]")!.getAttribute("viewBox")!.split(" ").map(Number);
  const esc = vw / 800;
  const px = (p: P) => ({ clientX: (p.x - vx) / esc, clientY: (p.y - vy) / esc });
  const tocarVentana = () => {
    const v = container.querySelector('[data-k="abertura"]')!;
    fireEvent.pointerDown(v, { pointerId: 3, ...px({ x: 20, y: 0 }) });
    fireEvent.pointerUp(v, { pointerId: 3, ...px({ x: 20, y: 0 }) });
  };
  const ventanas = () => (cambios.length ? cambios[cambios.length - 1].niveles[0].aberturas.length : 1);
  return { cambios, tocarVentana, ventanas };
}

describe("croquis: botón de eliminar", () => {
  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", class {
      observe() {}
      disconnect() {}
    });
    class PointerEventFalso extends MouseEvent {
      pointerId: number;
      constructor(tipo: string, init: PointerEventInit = {}) {
        super(tipo, init);
        this.pointerId = init.pointerId ?? 1;
      }
    }
    vi.stubGlobal("PointerEvent", PointerEventFalso);
    Object.defineProperty(window, "PointerEvent", { value: PointerEventFalso, configurable: true });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 800, height: 520, right: 800, bottom: 520, toJSON: () => ({}),
    } as DOMRect);
  });
  beforeEach(() => {
    avisos.length = 0;
  });

  it("sin nada elegido el botón está deshabilitado y explica qué hacer", () => {
    montar();
    fireEvent.keyDown(window, { key: "Escape" }); // al abrir puede quedar elegido el espacio recién formado
    const b = screen.getByRole("button", { name: AYUDA_ELIMINAR });
    expect(b).toBeDisabled();
    expect(b.getAttribute("title")).toBe(AYUDA_ELIMINAR);
  });

  it("elimina lo elegido solo después de confirmar, y Deshacer lo restaura", () => {
    const { tocarVentana, ventanas } = montar();
    tocarVentana();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar Ventana" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("¿Eliminar Ventana?");
    // Cancelar no borra.
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(ventanas()).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "Eliminar Ventana" }));
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(ventanas()).toBe(0);
    expect(avisos.at(-1)?.texto).toBe("Se eliminó: Ventana");
    act(() => avisos.at(-1)!.deshacer!());
    expect(ventanas()).toBe(1);
  });

  it("Supr pide la misma confirmación en lugar de borrar directo", () => {
    const { tocarVentana, ventanas } = montar();
    tocarVentana();
    fireEvent.keyDown(window, { key: "Delete" });
    expect(ventanas()).toBe(1);
    expect(screen.getByRole("alertdialog")).toHaveTextContent("¿Eliminar Ventana?");
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(ventanas()).toBe(0);
  });
});
