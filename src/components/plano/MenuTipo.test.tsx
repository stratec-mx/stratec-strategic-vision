import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MenuTipo } from "./MenuTipo";
import { IconoAbertura } from "./IconoAbertura";
import { ETIQUETA_ABERTURA, SUBTIPOS_PUERTA, type SubtipoPuerta } from "@/lib/plano/croquis";

const pintar = (onElegir = vi.fn()) =>
  render(
    <MenuTipo<SubtipoPuerta>
      valor="abatible"
      opciones={SUBTIPOS_PUERTA}
      etiquetas={ETIQUETA_ABERTURA}
      iconos={(v) => <IconoAbertura clase={v} />}
      aria="Tipo de puerta"
      onElegir={onElegir}
    />,
  );

describe("MenuTipo (selector de puerta)", () => {
  it("es un solo botón con flecha que despliega los estilos con su dibujo", () => {
    pintar();
    const boton = screen.getByRole("button", { name: "Tipo de puerta: Puerta abatible" });
    expect(boton.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(boton);
    expect(boton.getAttribute("aria-expanded")).toBe("true");
    const opciones = screen.getAllByRole("option");
    expect(opciones.map((o) => o.textContent)).toEqual(SUBTIPOS_PUERTA.map((t) => ETIQUETA_ABERTURA[t]));
    expect(opciones.every((o) => o.querySelector("svg path"))).toBe(true);
    expect(screen.getByRole("option", { name: "Puerta abatible" }).getAttribute("aria-selected")).toBe("true");
  });
  it("al elegir un estilo avisa y se cierra", () => {
    const onElegir = vi.fn();
    pintar(onElegir);
    fireEvent.click(screen.getByRole("button", { name: /Tipo de puerta/ }));
    fireEvent.click(screen.getByRole("option", { name: "Puerta corrediza" }));
    expect(onElegir).toHaveBeenCalledWith("corrediza");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
  it("se cierra con Escape sin cambiar nada", () => {
    const onElegir = vi.fn();
    pintar(onElegir);
    fireEvent.click(screen.getByRole("button", { name: /Tipo de puerta/ }));
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onElegir).not.toHaveBeenCalled();
  });
});
