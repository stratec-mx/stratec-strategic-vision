import { describe, expect, it } from "vitest";
import type { Expediente, PerfilIntegral } from "./tipos";
import {
  CLAVES_OMISION, OMISIONES, PARTES_DIAGNOSTICO, conOmision, estaOmitido, hayDatosEn, lineasNoRevisado, omisionesDe, sinOmision,
} from "./omisiones";

const perfil = (): PerfilIntegral => ({
  version: 1, giro: "comercio", modulos: ["prevencion_perdidas"], ficha: { responsable: "Consultor" }, metodo: {}, perfil: {},
});

describe("omisiones", () => {
  it("cubre los pasos 2, 4 y 5 y las cuatro partes del diagnóstico, con ejemplo de motivo", () => {
    expect([...CLAVES_OMISION]).toEqual([
      "inmueble", "riesgos", "tratamiento", "seguimiento", "pestel", "percepcion", "prevencion_perdidas", "proteccion_civil",
    ]);
    expect(PARTES_DIAGNOSTICO).toEqual(["pestel", "percepcion", "prevencion_perdidas", "proteccion_civil"]);
    expect(OMISIONES.riesgos.fases).toEqual([5, 6]);
    expect(OMISIONES.tratamiento.fases).toEqual([7]);
    expect(OMISIONES.seguimiento.fases).toEqual([8]);
    expect(OMISIONES.inmueble.ejemplo).toBe("Servicio sin visita: revisión documental");
    expect(OMISIONES.percepcion.ejemplo).toBe("Personal insuficiente para una encuesta anónima");
  });

  it("omitir pide motivo de al menos 5 letras", () => {
    expect(() => conOmision(perfil(), "riesgos", "   ", "u1")).toThrow(/al menos 5 letras/);
    expect(() => conOmision(perfil(), "riesgos", "no", "u1")).toThrow(/al menos 5 letras/);
  });

  it("guarda motivo, quién y cuándo sin tocar el resto del perfil", () => {
    const p = conOmision(perfil(), "riesgos", "  Verificación rápida: solo observaciones ", "u1", "2026-12-07T10:00:00Z");
    expect(p.omisiones).toEqual({ riesgos: { motivo: "Verificación rápida: solo observaciones", por: "u1", fecha: "2026-12-07T10:00:00Z" } });
    expect(p.ficha).toEqual({ responsable: "Consultor" });
    expect(p.modulos).toEqual(["prevencion_perdidas"]);
    expect(estaOmitido(p as PerfilIntegral, "riesgos")).toBe(true);
    // Sin perfil guardado (diagnóstico viejo) también funciona.
    expect(conOmision(null, "pestel", "Fuera del alcance contratado", null, "x").omisiones).toEqual({
      pestel: { motivo: "Fuera del alcance contratado", por: null, fecha: "x" },
    });
  });

  it("reactivar quita solo esa omisión y es reversible", () => {
    let p = conOmision(perfil(), "riesgos", "Verificación rápida", "u1", "f1");
    p = conOmision(p, "pestel", "Fuera del alcance contratado", "u1", "f2");
    p = sinOmision(p, "riesgos");
    expect(Object.keys(omisionesDe(p))).toEqual(["pestel"]);
    p = conOmision(p, "riesgos", "Otra vez fuera del alcance", "u2", "f3");
    expect(omisionesDe(p).riesgos).toEqual({ motivo: "Otra vez fuera del alcance", por: "u2", fecha: "f3" });
  });

  it("ignora claves desconocidas o mal formadas", () => {
    const raro = { omisiones: { riesgos: { motivo: "Válido" }, otra: { motivo: "x" }, pestel: "texto" } } as unknown as PerfilIntegral;
    expect(omisionesDe(raro)).toEqual({ riesgos: { motivo: "Válido", por: null, fecha: "" } });
    expect(omisionesDe(null)).toEqual({});
  });

  it("líneas para el informe en el orden del trabajo", () => {
    let p = conOmision(perfil(), "proteccion_civil", "Fuera del alcance contratado", null, "f");
    p = conOmision(p, "inmueble", "Servicio sin visita: revisión documental", null, "f");
    expect(lineasNoRevisado(p as PerfilIntegral)).toEqual([
      "No se revisó: Recorrido del inmueble y plano. Motivo: Servicio sin visita: revisión documental.",
      "No se revisó: Protección civil. Motivo: Fuera del alcance contratado.",
    ]);
  });

  it("detecta si ya hay datos en la parte que se va a omitir", () => {
    const vacio = {
      diagnostico: { site_id: null, integral_profile: null }, instrumentos: [{ code: "DIS-PP", versionId: "v-pp" }],
      preguntas: [{ id: "q1", instrument_version_id: "v-pp" }], respuestas: [], factores: [], escenarios: [], evaluaciones: [],
      tratamientos: [], recomendaciones: [], acciones: [], indicadores: [], seguimientos: [],
    } as unknown as Expediente;
    for (const c of CLAVES_OMISION) expect(hayDatosEn(vacio, c)).toBe(false);
    expect(hayDatosEn(vacio, "inmueble", 2)).toBe(true);
    const conDatos = { ...vacio, respuestas: [{ question_id: "q1" }], factores: [{}], escenarios: [{}], seguimientos: [{}], acciones: [{}] } as unknown as Expediente;
    expect(hayDatosEn(conDatos, "prevencion_perdidas")).toBe(true);
    expect(hayDatosEn(conDatos, "proteccion_civil")).toBe(false);
    expect(hayDatosEn(conDatos, "pestel")).toBe(true);
    expect(hayDatosEn(conDatos, "riesgos")).toBe(true);
    expect(hayDatosEn(conDatos, "tratamiento")).toBe(true);
    expect(hayDatosEn(conDatos, "seguimiento")).toBe(true);
  });
});
