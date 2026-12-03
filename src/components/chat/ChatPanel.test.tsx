import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ChatPanel from "./ChatPanel";

vi.mock("@/lib/analytics", () => ({ track: { chatMessage: vi.fn(), chatLead: vi.fn() } }));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe("ChatPanel: datos que manda al servidor", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    sessionStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();
    fetchMock = vi.fn().mockResolvedValue({ json: async () => ({ reply: "Hola, ¿en qué le ayudo?" }) });
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const escribir = async (texto: string) => {
    fireEvent.change(screen.getByLabelText("Escribe tu mensaje"), { target: { value: texto } });
    fireEvent.keyDown(screen.getByLabelText("Escribe tu mensaje"), { key: "Enter" });
    await waitFor(() => expect(screen.getAllByText("Hola, ¿en qué le ayudo?").length).toBeGreaterThan(0));
  };
  const cuerpo = (i: number) => JSON.parse(fetchMock.mock.calls[i][1].body as string);

  it("manda un id de conversación estable y la página", async () => {
    render(<MemoryRouter><ChatPanel onClose={() => {}} pathname="/servicios/dictamen-seguridad" /></MemoryRouter>);
    await escribir("Hola");
    await escribir("¿Atienden en Cuernavaca?");
    const [a, b] = [cuerpo(0), cuerpo(1)];
    expect(a.session_id).toMatch(UUID);
    expect(b.session_id).toBe(a.session_id);
    expect(a.page).toBe("/servicios/dictamen-seguridad");
    expect(b.messages.map((m: { role: string }) => m.role)).toEqual(["user", "assistant", "user"]);
  });

  it("«Nueva conversación» cambia el id", async () => {
    render(<MemoryRouter><ChatPanel onClose={() => {}} pathname="/" /></MemoryRouter>);
    await escribir("Hola");
    const primero = cuerpo(0).session_id;
    fireEvent.click(screen.getByText("Nueva conversación"));
    await escribir("Otra pregunta");
    expect(cuerpo(1).session_id).toMatch(UUID);
    expect(cuerpo(1).session_id).not.toBe(primero);
  });
});
