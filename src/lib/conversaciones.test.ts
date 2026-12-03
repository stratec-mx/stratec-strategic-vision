import { describe, expect, it } from "vitest";
import {
  FILTROS_INICIALES, detalleBitacora, enRango, errorDeBloqueo, filtrar, navegadorCorto, nivelDeRiesgo,
  rangoDeFechas, resumen, volumenPorOrigen, type Conversacion,
} from "./conversaciones";

const base: Conversacion = {
  id: "1", channel: "web", session_key: "k", started_at: "2026-12-02T16:00:00Z", last_message_at: "2026-12-02T16:05:00Z",
  message_count: 4, ip: "189.203.10.77", ip_prefix: "189.203.10.0/24", user_agent: null, page_path: "/servicios",
  phone: null, email: null, contact_name: null, lead_id: null, is_lead: false, summary: null,
  risk_flags: [], risk_score: 0, blocked_hits: 0,
};
const c = (o: Partial<Conversacion>): Conversacion => ({ ...base, ...o });

const lista = [
  c({ id: "a", risk_flags: ["inyeccion"], risk_score: 3 }),
  c({ id: "b", channel: "whatsapp", ip: null, ip_prefix: null, phone: "5217771234567", is_lead: true, contact_name: "Luis" }),
  c({ id: "c", risk_flags: ["clientes"], risk_score: 2, email: "x@y.mx", blocked_hits: 2 }),
];

describe("filtros", () => {
  it("sin filtros devuelve todo", () => {
    expect(filtrar(lista, FILTROS_INICIALES)).toHaveLength(3);
  });
  it("por canal, riesgo, señal y prospecto", () => {
    expect(filtrar(lista, { ...FILTROS_INICIALES, canal: "whatsapp" }).map((x) => x.id)).toEqual(["b"]);
    expect(filtrar(lista, { ...FILTROS_INICIALES, senal: "riesgo" }).map((x) => x.id)).toEqual(["a", "c"]);
    expect(filtrar(lista, { ...FILTROS_INICIALES, senal: "clientes" }).map((x) => x.id)).toEqual(["c"]);
    expect(filtrar(lista, { ...FILTROS_INICIALES, prospecto: "si" }).map((x) => x.id)).toEqual(["b"]);
  });
  it("busca por IP, nombre, correo y últimos dígitos del teléfono", () => {
    expect(filtrar(lista, { ...FILTROS_INICIALES, texto: "189.203" })).toHaveLength(2);
    expect(filtrar(lista, { ...FILTROS_INICIALES, texto: "luis" }).map((x) => x.id)).toEqual(["b"]);
    expect(filtrar(lista, { ...FILTROS_INICIALES, texto: "x@y" }).map((x) => x.id)).toEqual(["c"]);
    expect(filtrar(lista, { ...FILTROS_INICIALES, texto: "777 123 4567" }).map((x) => x.id)).toEqual(["b"]);
  });
});

describe("resumen y volumen", () => {
  it("cuenta riesgo, prospectos e intentos bloqueados", () => {
    expect(resumen(lista)).toEqual({ total: 3, conRiesgo: 2, altas: 1, prospectos: 1, intentosBloqueados: 2 });
  });
  it("agrupa por IP o número en 24 h", () => {
    const ahora = new Date("2026-12-03T10:00:00Z").getTime();
    const v = volumenPorOrigen([...lista, c({ id: "viejo", last_message_at: "2026-11-01T00:00:00Z" })], ahora);
    expect(v[0]).toEqual({ origen: "189.203.10.77", canal: "web", conversaciones: 2, mensajes: 8 });
    expect(v[1].origen).toBe("5217771234567");
    expect(v).toHaveLength(2);
  });
  it("niveles de riesgo", () => {
    expect([0, 1, 2, 3, 8].map(nivelDeRiesgo)).toEqual(["ninguno", "bajo", "medio", "alto", "alto"]);
  });
});

describe("bloqueos", () => {
  it("valida lo que se escribe", () => {
    expect(errorDeBloqueo("ip", "189.203.10.77")).toBeNull();
    expect(errorDeBloqueo("ip", "2806:2f0:9000::1")).toBeNull();
    expect(errorDeBloqueo("ip", "999.1.1.1")).toMatch(/IP/);
    expect(errorDeBloqueo("phone", "777 123 4567")).toBeNull();
    expect(errorDeBloqueo("phone", "12345")).toMatch(/10 dígitos/);
    expect(errorDeBloqueo("email", "malo@x.com")).toBeNull();
    expect(errorDeBloqueo("email", "malo")).toMatch(/Correo/);
    expect(errorDeBloqueo("ip", "  ")).toMatch(/Escribe/);
  });
});

describe("borrar por fechas", () => {
  it("convierte días de Cuernavaca a un rango [desde, hasta)", () => {
    expect(rangoDeFechas("2026-12-01", "2026-12-02")).toEqual({ desde: "2026-12-01T06:00:00.000Z", hasta: "2026-12-03T06:00:00.000Z" });
    expect(rangoDeFechas("2026-12-02", "2026-12-01")).toBeNull();
    expect(rangoDeFechas("", "2026-12-01")).toBeNull();
  });
  it("cuenta lo que se borraría y respeta prospectos", () => {
    const r = rangoDeFechas("2026-12-02", "2026-12-02")!;
    expect(enRango(lista, r, "todos", true).map((x) => x.id)).toEqual(["a", "c"]);
    expect(enRango(lista, r, "todos", false)).toHaveLength(3);
    expect(enRango(lista, r, "whatsapp", false).map((x) => x.id)).toEqual(["b"]);
  });
});

describe("textos", () => {
  it("resume el navegador", () => {
    expect(navegadorCorto("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit Version/18.0 Mobile Safari/604.1")).toBe("Safari · iOS");
    expect(navegadorCorto("python-requests/2.32")).toBe("Script");
    expect(navegadorCorto(null)).toBe("—");
  });
  it("describe la bitácora", () => {
    expect(detalleBitacora({ id: 1, action: "bloquear", actor: null, created_at: "", detail: { tipo: "ip", valor: "1.2.3.4", motivo: "spam" } }))
      .toBe("IP 1.2.3.4 · spam");
    expect(detalleBitacora({ id: 2, action: "borrar_seleccion", actor: null, created_at: "", detail: { borradas: 3 } })).toBe("3 conversaciones");
  });
});
