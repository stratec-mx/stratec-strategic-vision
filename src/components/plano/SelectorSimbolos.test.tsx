import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { SelectorSimbolos } from "./SelectorSimbolos";
import { registrarPersonalizados, type SimboloPersonal } from "@/lib/plano/simbolos";

const propio: SimboloPersonal = { id: "p1", etiqueta: "Intercomunicador", glifo: "IN", color: "#1D4ED8", sensible: false };
afterEach(() => registrarPersonalizados([]));

describe("SelectorSimbolos: elementos propios", () => {
  it("al crear un elemento se elige su icono y su apartado", () => {
    const crear = vi.fn();
    render(<SelectorSimbolos activo={null} elegir={() => {}} crear={crear} />);
    fireEvent.click(screen.getByRole("button", { name: /Crear un elemento/ }));
    const form = screen.getByRole("form", { name: "Elemento nuevo" });
    fireEvent.change(within(form).getByRole("textbox", { name: "Nombre del elemento" }), { target: { value: "Lector" } });
    fireEvent.change(within(form).getByRole("combobox"), { target: { value: "acceso" } });
    fireEvent.click(within(form).getByRole("button", { name: "Lector biométrico" }));
    expect(within(form).queryByRole("textbox", { name: /letras/ })).toBeNull();
    fireEvent.click(within(form).getByRole("button", { name: "Guardar elemento" }));
    expect(crear).toHaveBeenCalledWith(expect.objectContaining({ etiqueta: "Lector", categoria: "acceso", icono: "huella" }));
  });
  it("con el lápiz se cambia de apartado (así se hace en el teléfono)", () => {
    registrarPersonalizados([propio]);
    const editar = vi.fn();
    render(<SelectorSimbolos activo={null} elegir={() => {}} crear={() => {}} editar={editar} personales={[propio]} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Intercomunicador" }));
    const form = screen.getByRole("form", { name: "Editar elemento" });
    fireEvent.change(within(form).getByRole("combobox"), { target: { value: "seguridad" } });
    fireEvent.click(within(form).getByRole("button", { name: "Guardar cambios" }));
    expect(editar).toHaveBeenCalledWith("p1", expect.objectContaining({ categoria: "seguridad", etiqueta: "Intercomunicador" }));
  });
  it("se arrastra a otro apartado", () => {
    registrarPersonalizados([propio]);
    const editar = vi.fn();
    const { container } = render(<SelectorSimbolos activo={null} elegir={() => {}} crear={() => {}} editar={editar} personales={[propio]} />);
    const datos: Record<string, string> = {};
    const dataTransfer = { setData: (k: string, v: string) => (datos[k] = v), getData: (k: string) => datos[k] ?? "", effectAllowed: "", dropEffect: "" };
    const arrastrable = screen.getByRole("button", { name: "Intercomunicador" }).parentElement!;
    expect(arrastrable.getAttribute("draggable")).toBe("true");
    fireEvent.dragStart(arrastrable, { dataTransfer });
    const riesgos = container.querySelector('[data-categoria="riesgo"]')!;
    fireEvent.dragOver(riesgos, { dataTransfer });
    fireEvent.drop(riesgos, { dataTransfer });
    expect(editar).toHaveBeenCalledWith("p1", { categoria: "riesgo" });
  });
  it("los elementos del catálogo no se arrastran ni se editan", () => {
    render(<SelectorSimbolos activo={null} elegir={() => {}} crear={() => {}} editar={() => {}} personales={[]} />);
    expect(screen.getByRole("button", { name: "Extintor" }).parentElement!.getAttribute("draggable")).toBe("false");
    expect(screen.queryByRole("button", { name: "Editar Extintor" })).toBeNull();
  });
});
