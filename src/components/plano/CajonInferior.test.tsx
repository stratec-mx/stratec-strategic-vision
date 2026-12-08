import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { CajonInferior } from "./CajonInferior";
import type { NivelCajon } from "@/lib/plano/cajon";

function Prueba({ inicial = "medio" as NivelCajon, plegado = false }) {
  const [nivel, setNivel] = useState<NivelCajon>(inicial);
  return (
    <CajonInferior nivel={nivel} setNivel={setNivel} plegado={plegado} resumen="Elementos · Bodega">
      <p>Contenido del panel</p>
    </CajonInferior>
  );
}
const cajon = () => screen.getByRole("region", { name: "Panel del inmueble" });

describe("CajonInferior", () => {
  it("se oculta y se muestra con el botón del asa", () => {
    render(<Prueba />);
    expect(cajon().dataset.nivel).toBe("medio");
    fireEvent.click(screen.getByRole("button", { name: "Ocultar panel" }));
    expect(cajon().dataset.nivel).toBe("cerrado");
    expect(screen.getByText("Elementos · Bodega")).toBeTruthy(); // el resumen sigue a la vista
    const mostrar = screen.getByRole("button", { name: "Mostrar panel" });
    expect(mostrar.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(mostrar);
    expect(cajon().dataset.nivel).toBe("medio");
  });

  it("con el teclado sube y baja de altura", () => {
    render(<Prueba inicial="cerrado" />);
    const asa = screen.getByRole("button", { name: "Mostrar panel" });
    fireEvent.keyDown(asa, { key: "ArrowUp" });
    expect(cajon().dataset.nivel).toBe("medio");
    fireEvent.keyDown(asa, { key: "ArrowUp" });
    expect(cajon().dataset.nivel).toBe("completo");
    fireEvent.keyDown(asa, { key: "ArrowDown" });
    expect(cajon().dataset.nivel).toBe("medio");
  });

  it("al colocar una cámara baja a lo mínimo y al terminar regresa a como estaba", () => {
    const { rerender } = render(<Prueba inicial="completo" />);
    expect(cajon().dataset.nivel).toBe("completo");
    rerender(<Prueba inicial="completo" plegado />);
    expect(cajon().dataset.nivel).toBe("cerrado");
    rerender(<Prueba inicial="completo" />);
    expect(cajon().dataset.nivel).toBe("completo");
  });
});
