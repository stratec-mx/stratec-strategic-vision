import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { datosIniciales, nuevoInmueble, type Inmueble } from "./inmuebles";
import { filaPlano, filaSitio, pendienteDeSubir, revisarNube, subirInmueble, unirConNube, type ProyectoPlano } from "./nube";

const bodega = datosIniciales().inmuebles.find((i) => i.nombre.startsWith("Bodega"))!;
const proyecto: ProyectoPlano = { id: "p1", code: "PRY-2026-001", name: "Plantas Morelos", client_id: "c1", sector_module: "empresarial_institucional", is_demo: false };

/** Cliente falso de Supabase: guarda las tablas en memoria y anota cada operación. */
function baseFalsa(inicial: Record<string, Record<string, unknown>[]> = {}) {
  const tablas: Record<string, Record<string, unknown>[]> = { project_study_objects: [], study_objects: [], sites: [], site_plans: [], ...inicial };
  const ops: string[] = [];
  const from = (t: string) => {
    let filtro: [string, unknown] | null = null;
    let op: "select" | "insert" | "update" | "delete" = "select";
    let valores: Record<string, unknown> = {};
    const filas = () => (tablas[t] ?? []).filter((f) => !filtro || f[filtro[0]] === filtro[1]);
    const q = {
      select: () => q,
      insert: (v: Record<string, unknown>) => {
        op = "insert";
        valores = v;
        return q;
      },
      update: (v: Record<string, unknown>) => {
        op = "update";
        valores = v;
        return q;
      },
      delete: () => {
        op = "delete";
        return q;
      },
      eq: (c: string, v: unknown) => {
        filtro = [c, v];
        return q;
      },
      limit: () => q,
      not: () => q,
      then: (ok: (r: { data: unknown; error: unknown }) => void) => {
        ops.push(`${op} ${t}`);
        if (op === "insert") (tablas[t] ??= []).push({ ...valores });
        if (op === "update") filas().forEach((f) => Object.assign(f, valores));
        if (op === "delete") tablas[t] = (tablas[t] ?? []).filter((f) => !filas().includes(f));
        ok({ data: op === "delete" ? null : filas(), error: null });
      },
    };
    return q;
  };
  return { sb: { from } as unknown as SupabaseClient, tablas, ops };
}

describe("plano en la base", () => {
  it("arma el plano con el perímetro cerrado, la superficie y el dibujo sin la copia de la base", () => {
    const inm: Inmueble = { ...bodega, nube: { sitioId: "s", planoId: "p", subido: "x" } };
    const f = filaPlano(inm);
    const anillo = (f.perimeter_geojson as { coordinates: number[][][] }).coordinates[0];
    expect(anillo).toHaveLength(bodega.perimetro.length + 1);
    expect(anillo[0]).toEqual(anillo[anillo.length - 1]);
    expect(f.measured_area_m2).toBeCloseTo(600, -1);
    expect(f.measurement_method).toBe("levantamiento_campo");
    expect("nube" in f.drawing).toBe(false);
    expect(f.drawing.croquis.niveles.length).toBeGreaterThan(0);
  });

  it("un inmueble sin predio se guarda con su ubicación y sin perímetro", () => {
    const inm = nuevoInmueble([-99.2, 18.9]);
    expect(filaPlano(inm).perimeter_geojson).toBeNull();
    expect(filaSitio(inm)).toMatchObject({ latitude: 18.9, longitude: -99.2 });
  });

  it("solo sube los inmuebles con proyecto y con cambios", () => {
    const inm = nuevoInmueble([-99.2, 18.9]);
    expect(pendienteDeSubir(inm)).toBe(false);
    const conProyecto = { ...inm, proyectoId: "p1" };
    expect(pendienteDeSubir(conProyecto)).toBe(true);
    expect(pendienteDeSubir({ ...conProyecto, nube: { sitioId: "s", planoId: "p", subido: inm.actualizado } })).toBe(false);
  });

  it("al unir, queda la versión más reciente de cada inmueble", () => {
    const a = { ...nuevoInmueble([0, 0]), id: "a", nombre: "local", actualizado: "2026-12-04T10:00:00Z" };
    const remotoViejo = { ...a, nombre: "remoto", actualizado: "2026-12-03T10:00:00Z", nube: { sitioId: "s", planoId: "p", subido: "2026-12-03T10:00:00Z" } };
    const b = { ...nuevoInmueble([0, 0]), id: "b", nombre: "otro equipo" };
    const r = unirConNube([a], [remotoViejo, b]);
    expect(r.find((i) => i.id === "a")).toMatchObject({ nombre: "local", nube: { sitioId: "s" } });
    expect(r.find((i) => i.id === "b")?.nombre).toBe("otro equipo");
  });

  it("la primera vez crea el objeto de estudio del proyecto, el sitio y el plano; después solo actualiza", async () => {
    const { sb, tablas, ops } = baseFalsa();
    const inm = { ...bodega, proyectoId: proyecto.id };
    const copia = await subirInmueble(sb, inm, proyecto);
    expect(tablas.study_objects).toHaveLength(1);
    expect(tablas.study_objects[0]).toMatchObject({ client_id: "c1", object_type: "empresa", sector_module: "empresarial_institucional" });
    expect(tablas.project_study_objects[0]).toMatchObject({ project_id: "p1", is_primary: true });
    expect(tablas.sites[0]).toMatchObject({ id: copia.sitioId, name: bodega.nombre });
    expect(tablas.site_plans[0]).toMatchObject({ id: copia.planoId, site_id: copia.sitioId });

    ops.length = 0;
    const segundo = { ...inm, nombre: "Bodega renombrada", nube: copia };
    const copia2 = await subirInmueble(sb, segundo, proyecto);
    expect(copia2).toMatchObject({ sitioId: copia.sitioId, planoId: copia.planoId });
    expect(ops.filter((o) => o.startsWith("insert"))).toEqual([]);
    expect(tablas.sites[0].name).toBe("Bodega renombrada");
  });

  it("dos inmuebles del mismo proyecto comparten el objeto de estudio", async () => {
    const { sb, tablas } = baseFalsa();
    await subirInmueble(sb, { ...bodega, proyectoId: "p1" }, proyecto);
    await subirInmueble(sb, { ...nuevoInmueble([-99.1, 18.8]), proyectoId: "p1" }, proyecto);
    expect(tablas.study_objects).toHaveLength(1);
    expect(tablas.sites).toHaveLength(2);
    expect(new Set(tablas.sites.map((s) => s.study_object_id)).size).toBe(1);
  });

  it("si la columna del dibujo no existe, avisa que la base no está lista", async () => {
    const sb = { from: () => ({ select: () => ({ limit: async () => ({ error: { code: "42703" } }) }) }) } as unknown as SupabaseClient;
    expect(await revisarNube(sb)).toBe("sin_tabla");
  });
});
