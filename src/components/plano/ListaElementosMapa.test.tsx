import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ListaElementosMapa } from "./ListaElementosMapa";
import { datosIniciales } from "@/lib/plano/inmuebles";

const bodega = () => datosIniciales().inmuebles.find((i) => i.nombre.startsWith("Bodega"))!;

describe("ListaElementosMapa", () => {
  it("se despliega, filtra y al tocar una fila la entrega para centrar el mapa", () => {
    const onElegir = vi.fn();
    const inm = bodega();
    render(<ListaElementosMapa inm={inm} onElegir={onElegir} />);
    fireEvent.click(screen.getByRole("button", { name: /Elementos \(\d+\)/ }));
    const lista = screen.getByRole("dialog", { name: "Elementos del inmueble" });
    expect(lista).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Buscar elemento" }), { target: { value: "camara" } });
    const filas = screen.getAllByRole("button", { name: /^Cámara \d/ });
    expect(filas.length).toBe(inm.elementos.filter((e) => e.tipo === "camara").length);
    fireEvent.click(filas[0]);
    expect(onElegir).toHaveBeenCalledWith(expect.objectContaining({ clase: "elemento", texto: "Cámara 1" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
