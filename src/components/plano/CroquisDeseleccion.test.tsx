import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { agregarAbertura, agregarMuro, nivelVacio, type Croquis, type Nivel, type P } from "@/lib/plano/croquis";
import { CroquisEditor } from "./CroquisEditor";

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
  const croquis: Croquis = { niveles: [cuartoConVentana()] };
  const cambios: Croquis[] = [];
  const { container } = render(<CroquisEditor croquis={croquis} onChange={(c) => cambios.push(c)} />);
  const [vx, vy, vw] = container.querySelector("svg[role=application]")!.getAttribute("viewBox")!.split(" ").map(Number);
  const esc = vw / 800;
  const px = (p: P) => ({ clientX: (p.x - vx) / esc, clientY: (p.y - vy) / esc });
  const ventana = () => container.querySelector('[data-k="abertura"]')!;
  let id = 1;
  const tocar = (p: P = { x: 20, y: 0 }) => {
    id++;
    fireEvent.pointerDown(ventana(), { pointerId: id, ...px(p) });
    fireEvent.pointerUp(ventana(), { pointerId: id, ...px(p) });
  };
  const arrastrar = (de: P, a: P) => {
    id++;
    fireEvent.pointerDown(ventana(), { pointerId: id, ...px(de) });
    fireEvent.pointerMove(ventana(), { pointerId: id, ...px({ x: (de.x + a.x) / 2, y: de.y }) });
    fireEvent.pointerMove(ventana(), { pointerId: id, ...px(a) });
    fireEvent.pointerUp(ventana(), { pointerId: id, ...px(a) });
  };
  const elegida = () => (screen.queryByRole("region", { name: "Lo seleccionado" })?.textContent ?? "").includes("Ventana");
  return { cambios, tocar, arrastrar, elegida };
}

describe("croquis: deseleccionar", () => {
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

  it("tocar un elemento lo elige y tocarlo otra vez lo deselecciona", () => {
    const { tocar, elegida, cambios } = montar();
    tocar();
    expect(elegida()).toBe(true);
    tocar();
    expect(elegida()).toBe(false);
    expect(cambios).toHaveLength(0);
  });

  it("arrastrar el elemento elegido lo mueve sin deseleccionarlo", () => {
    const { tocar, arrastrar, elegida, cambios } = montar();
    tocar();
    arrastrar({ x: 20, y: 0 }, { x: 24, y: 0 });
    expect(cambios.length).toBeGreaterThan(0);
    expect(elegida()).toBe(true);
  });

  it("Esc y la X de la ficha deseleccionan", () => {
    const { tocar, elegida } = montar();
    tocar();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(elegida()).toBe(false);
    tocar();
    expect(elegida()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar ficha" }));
    expect(elegida()).toBe(false);
  });
});
