import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { BarraTrabajo } from "./BarraTrabajo";

describe("BarraTrabajo", () => {
  it("muestra las herramientas con su nombre y botones de 44 px", () => {
    render(<BarraTrabajo herramienta="navegar" vertical={false} onAccion={() => {}} />);
    const barra = screen.getByRole("toolbar", { name: "Herramientas del mapa" });
    expect(barra.getAttribute("aria-orientation")).toBe("horizontal");
    for (const n of ["Poner cámara", "Poner elemento", "Marcar hallazgo o punto vulnerable", "Editar contorno", "Mi ubicación"]) {
      expect(screen.getByRole("button", { name: n }).className).toContain("h-11 w-11");
    }
  });
  it("marca la herramienta activa", () => {
    render(<BarraTrabajo herramienta="simbolo:camara" vertical onAccion={() => {}} />);
    expect(screen.getByRole("button", { name: "Poner cámara" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Mover el mapa y elegir" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("toolbar").getAttribute("aria-orientation")).toBe("vertical");
  });
  it("avisa qué botón se tocó", () => {
    const onAccion = vi.fn();
    render(<BarraTrabajo herramienta="navegar" vertical={false} onAccion={onAccion} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar contorno" }));
    fireEvent.click(screen.getByRole("button", { name: "Mi ubicación" }));
    expect(onAccion.mock.calls.map((c) => c[0])).toEqual(["contorno", "ubicacion"]);
  });
  it("Mi ubicación se ve encendida mientras sigue la posición", () => {
    const { rerender } = render(<BarraTrabajo herramienta="navegar" vertical={false} onAccion={() => {}} />);
    expect(screen.getByRole("button", { name: "Mi ubicación" }).getAttribute("aria-pressed")).toBe("false");
    rerender(<BarraTrabajo herramienta="navegar" vertical={false} ubicacionActiva onAccion={() => {}} />);
    expect(screen.getByRole("button", { name: "Mi ubicación" }).getAttribute("aria-pressed")).toBe("true");
  });
});
