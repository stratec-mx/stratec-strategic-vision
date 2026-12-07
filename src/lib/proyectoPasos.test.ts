import { describe, expect, it } from "vitest";
import {
  PASOS, PASO_DE_MODULO, esPaso, estadoFases, estadoPasos, pendientesAntes, rutaPaso, volverAlPaso, type DatosEstado,
} from "./proyectoPasos";

const fases = (estados: Record<number, string>) => Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, estados[n] ?? "pendiente"]));
const datos = (x: Partial<DatosEstado> = {}): DatosEstado => ({
  proyecto: { status: "activo" }, equipo: 2, fases: fases({}), omisiones: {}, diagnosticos: 1, escenarios: 0, inmuebles: 0,
  documentos: [], ...x,
});

describe("proyecto por pasos", () => {
  it("son seis pasos numerados en el orden del trabajo", () => {
    expect(PASOS.map((p) => `${p.n} ${p.label}`)).toEqual([
      "1 Datos del proyecto y equipo", "2 Inmueble y plano", "3 Diagnóstico", "4 Riesgos", "5 Tratamiento y seguimiento", "6 Informe",
    ]);
    // Solo 2, 4 y 5 se pueden omitir (5 por partes: tratamiento y seguimiento).
    expect(PASOS.filter((p) => p.omitibles.length).map((p) => p.n)).toEqual([2, 4, 5]);
    expect(PASOS.find((p) => p.id === "tratamiento")!.omitibles).toEqual(["tratamiento", "seguimiento"]);
  });

  it("arma la ruta con el diagnóstico elegido y sin segmento para el paso 1", () => {
    expect(rutaPaso("p1", "datos")).toBe("/app/proyectos/p1");
    expect(rutaPaso("p1", "riesgos", "a1")).toBe("/app/proyectos/p1/riesgos?diagnostico=a1");
    expect(rutaPaso("p1", "diagnostico", "a1", { pestana: "flujo" })).toBe("/app/proyectos/p1/diagnostico?diagnostico=a1&pestana=flujo");
    expect(esPaso("informe")).toBe(true);
    expect(esPaso("otro")).toBe(false);
    expect(PASO_DE_MODULO).toEqual({ inspecciones: "diagnostico", riesgos: "riesgos", tratamiento: "tratamiento" });
  });

  it("estado de un grupo de fases", () => {
    expect(estadoFases(["completada", "no_aplica"], false)).toBe("completo");
    expect(estadoFases(["no_aplica", "no_aplica"], true)).toBe("omitido");
    expect(estadoFases(["completada", "pendiente"], false)).toBe("en_curso");
    expect(estadoFases(["pendiente", "en_curso"], false)).toBe("en_curso");
    expect(estadoFases(["pendiente", "pendiente"], false)).toBe("pendiente");
    // Con datos capturados ya está en curso aunque las fases sigan pendientes.
    expect(estadoFases(["pendiente", "pendiente"], true)).toBe("en_curso");
    // Fases que no llegaron (sin leer) no cuentan como completas.
    expect(estadoFases([undefined, "completada"], false)).toBe("en_curso");
  });

  it("deriva el estado de los seis pasos de las fases, las omisiones y los datos", () => {
    const e = estadoPasos(datos({
      fases: fases({ 1: "completada", 2: "completada", 3: "completada", 4: "en_curso", 5: "completada", 6: "completada" }),
      omisiones: { seguimiento: { motivo: "El servicio termina con la entrega del informe", por: null, fecha: "" } },
      documentos: ["draft"],
    }));
    expect(e).toEqual({
      datos: "completo", inmueble: "completo", diagnostico: "en_curso", riesgos: "completo", tratamiento: "pendiente", informe: "en_curso",
    });
  });

  it("paso 1: completo con el proyecto Activo y equipo; si no, en curso", () => {
    expect(estadoPasos(datos()).datos).toBe("completo");
    expect(estadoPasos(datos({ equipo: 0 })).datos).toBe("en_curso");
    expect(estadoPasos(datos({ proyecto: { status: "propuesta" } })).datos).toBe("en_curso");
    expect(estadoPasos(datos({ proyecto: null })).datos).toBe("pendiente");
  });

  it("omitido manda sobre las fases; tratamiento y seguimiento se omiten por separado", () => {
    const r = { motivo: "Fuera del alcance contratado", por: null, fecha: "" };
    expect(estadoPasos(datos({ omisiones: { inmueble: r }, inmuebles: 3 })).inmueble).toBe("omitido");
    expect(estadoPasos(datos({ omisiones: { riesgos: r }, escenarios: 4 })).riesgos).toBe("omitido");
    expect(estadoPasos(datos({ omisiones: { tratamiento: r } })).tratamiento).toBe("pendiente");
    expect(estadoPasos(datos({ omisiones: { tratamiento: r }, fases: fases({ 8: "completada" }) })).tratamiento).toBe("completo");
    expect(estadoPasos(datos({ omisiones: { tratamiento: r, seguimiento: r } })).tratamiento).toBe("omitido");
    // Las fases en "No aplica" desde Proyectos también se ven como omitidas.
    expect(estadoPasos(datos({ fases: fases({ 5: "no_aplica", 6: "no_aplica" }) })).riesgos).toBe("omitido");
  });

  it("diagnóstico pendiente sin diagnósticos; riesgos en curso con escenarios; informe completo con documento final o entregado", () => {
    expect(estadoPasos(datos({ diagnosticos: 0 })).diagnostico).toBe("pendiente");
    expect(estadoPasos(datos({ escenarios: 2 })).riesgos).toBe("en_curso");
    expect(estadoPasos(datos({ inmuebles: 1 })).inmueble).toBe("en_curso");
    expect(estadoPasos(datos({ documentos: [] })).informe).toBe("pendiente");
    expect(estadoPasos(datos({ documentos: ["draft", "delivered"] })).informe).toBe("completo");
  });

  it("solo avisa de los pasos anteriores pendientes (el orden no se impone)", () => {
    const e = estadoPasos(datos({ diagnosticos: 0 }));
    expect(pendientesAntes(e, "informe").map((p) => p.n)).toEqual([2, 3, 4, 5]);
    expect(pendientesAntes(e, "datos")).toEqual([]);
    expect(pendientesAntes(e, "inmueble")).toEqual([]);
  });
});

describe("volverAlPaso", () => {
  it("acepta solo rutas de pasos de un proyecto del panel", () => {
    expect(volverAlPaso("/app/proyectos/p1/inmueble?diagnostico=a1")).toMatchObject({ ruta: "/app/proyectos/p1/inmueble?diagnostico=a1", paso: { n: 2 } });
    expect(volverAlPaso("/app/proyectos/p1")?.paso.n).toBe(1);
    expect(volverAlPaso("/app/proyectos/p1/informe")?.paso.label).toBe("Informe");
    expect(volverAlPaso("https://otro.sitio/app/proyectos/p1")).toBeNull();
    expect(volverAlPaso("//otro.sitio/app/proyectos/p1")).toBeNull();
    expect(volverAlPaso("/app/proyectos/p1/otro")).toBeNull();
    expect(volverAlPaso(null)).toBeNull();
  });
});
