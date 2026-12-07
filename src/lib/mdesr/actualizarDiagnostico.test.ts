// actualizarDiagnostico conserva las omisiones guardadas cuando la ficha o la
// percepción escriben el perfil completo; solo guardarOmision las cambia.
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { actualizarDiagnostico, type Extras15, type PerfilIntegral } from "@/lib/mdesr";

const omision = { motivo: "Fuera del alcance contratado", por: "u1", fecha: "2026-12-01T10:00:00Z" };

function falsoSb(guardado: Partial<PerfilIntegral> | null) {
  const updates: Record<string, unknown>[] = [];
  const sb = {
    from: () => {
      let fila: Record<string, unknown> | null = null;
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.eq = () => q;
      q.limit = () => q;
      q.update = (f: Record<string, unknown>) => { fila = f; return q; };
      q.then = (ok: (v: unknown) => unknown) => {
        if (fila) { updates.push(fila); return Promise.resolve({ data: [{ id: "a1" }], error: null }).then(ok); }
        return Promise.resolve({ data: [{ integral_profile: guardado }], error: null }).then(ok);
      };
      return q;
    },
  } as unknown as SupabaseClient;
  return { sb, updates };
}

const extras: Extras15 = { columnas: true };
const perfil = (o?: PerfilIntegral["omisiones"]): PerfilIntegral =>
  ({ version: 1, giro: "comercio", modulos: [], ficha: { responsable: "X" }, metodo: {}, perfil: {}, ...(o ? { omisiones: o } : {}) }) as PerfilIntegral;

describe("actualizarDiagnostico y las omisiones", () => {
  it("al guardar la ficha conserva una omisión que se registró después de abrirla", async () => {
    const { sb, updates } = falsoSb(perfil({ pestel: omision }));
    await actualizarDiagnostico(sb, "a1", { integral_profile: perfil() }, extras);
    expect((updates[0].integral_profile as PerfilIntegral).omisiones).toEqual({ pestel: omision });
    expect((updates[0].integral_profile as PerfilIntegral).ficha).toEqual({ responsable: "X" });
  });

  it("una copia vieja no revive una omisión ya reactivada", async () => {
    const { sb, updates } = falsoSb(perfil());
    await actualizarDiagnostico(sb, "a1", { integral_profile: perfil({ pestel: omision }) }, extras);
    expect((updates[0].integral_profile as PerfilIntegral).omisiones).toBeUndefined();
  });

  it("guardarOmision (omisiones: escribir) sí las cambia", async () => {
    const { sb, updates } = falsoSb(perfil({ pestel: omision }));
    await actualizarDiagnostico(sb, "a1", { integral_profile: perfil({}) }, extras, { omisiones: "escribir" });
    expect((updates[0].integral_profile as PerfilIntegral).omisiones).toEqual({});
  });
});
