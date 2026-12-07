// Guarda o quita una omisión en el diagnóstico (integral_profile.omisiones) y,
// si la persona puede marcar fases, pone en "No aplica" las fases que le
// tocan. Las fases ya completadas o ya en "No aplica" no se tocan. El estado y
// las notas anteriores quedan en la omisión (fasesPrevias) y se regresan al
// reactivar. Los errores de las fases no detienen la omisión: la base decide
// quién marca fases.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { MdesrError, actualizarDiagnostico, errorMdesr, type DiagnosticoResumen, type Extras15, type FasePrevia, type PerfilIntegral } from "@/lib/mdesr";
import { OMISIONES, conOmision, omisionesDe, sinOmision, type ClaveOmision } from "@/lib/mdesr/omisiones";

export const MENSAJE_SIN_PERFIL = "Para omitir partes del trabajo falta una actualización de la base de datos. Pídela al administrador del sistema.";

/** Por qué no se puede omitir o reactivar (o null si se puede). */
export function bloqueoOmision(ctx: ContextoMdesr, diag: DiagnosticoResumen | null, editable: boolean, motivoBloqueo?: string | null): string | null {
  if (!diag) return "Para omitir, primero crea el diagnóstico del proyecto en el paso 3: ahí queda el registro.";
  if (!ctx.extras.columnas) return MENSAJE_SIN_PERFIL;
  return editable ? null : (motivoBloqueo ?? "Tu usuario no puede cambiar este diagnóstico.");
}

export interface CambioOmision {
  diagnosticoId: string;
  proyectoId: string;
  clave: ClaveOmision;
  /** null = reactivar. */
  motivo: string | null;
  por: string | null;
  /** La persona puede marcar fases y el proyecto tiene un solo diagnóstico. */
  puedeFases: boolean;
}

/** Fases que cambiaron ("No aplica" al omitir, su estado anterior al reactivar). */
export async function guardarOmision(sb: SupabaseClient, extras: Extras15, c: CambioOmision): Promise<number[]> {
  // Falta el script 15 (columna assessments.integral_profile).
  if (!extras.columnas) throw new MdesrError(MENSAJE_SIN_PERFIL);
  // Se lee el perfil guardado justo antes de escribir para no pisar cambios de la ficha.
  const { data, error } = await sb.from("assessments").select("integral_profile").eq("id", c.diagnosticoId).limit(1);
  if (error) throw new MdesrError(errorMdesr(error, "No se pudo leer el diagnóstico"));
  const actual = ((data as { integral_profile: Partial<PerfilIntegral> | null }[] | null)?.[0]?.integral_profile) ?? null;
  const previo = omisionesDe(actual)[c.clave];
  const fases = c.puedeFases ? OMISIONES[c.clave].fases : [];

  if (c.motivo === null) {
    await actualizarDiagnostico(sb, c.diagnosticoId, { integral_profile: sinOmision(actual, c.clave) as PerfilIntegral }, extras, { omisiones: "escribir" });
    return restaurarFases(sb, c.proyectoId, previo?.motivo ?? "", c.puedeFases ? previo?.fasesPrevias ?? {} : {});
  }

  // Omitir: solo las fases que no están completadas ni ya en "No aplica".
  const previas: Record<string, FasePrevia> = {};
  for (const fase of fases) {
    try {
      const r = await sb.from("project_phases").select("status, notes").eq("project_id", c.proyectoId).eq("phase", fase).limit(1);
      const f = (r.data as FasePrevia[] | null)?.[0];
      if (f && f.status !== "completada" && f.status !== "no_aplica") previas[String(fase)] = { status: f.status, notes: f.notes ?? null };
    } catch {
      /* Sin lectura no se toca la fase. */
    }
  }
  const nuevo = conOmision(actual, c.clave, c.motivo, c.por, undefined, previas);
  await actualizarDiagnostico(sb, c.diagnosticoId, { integral_profile: nuevo as PerfilIntegral }, extras, { omisiones: "escribir" });

  const cambiadas: number[] = [];
  for (const fase of Object.keys(previas).map(Number)) {
    try {
      const r = await sb.from("project_phases")
        .update({ status: "no_aplica", notes: c.motivo.trim(), completed_at: null, completed_by: null })
        .eq("project_id", c.proyectoId).eq("phase", fase).select("phase");
      if (!r.error && (r.data as unknown[] | null)?.length) cambiadas.push(fase);
    } catch {
      /* La base decide quién marca fases. */
    }
  }
  return cambiadas;
}

/** Al reactivar, regresa a su estado anterior las fases que siguen en "No aplica" con el motivo de esta omisión. */
async function restaurarFases(sb: SupabaseClient, proyectoId: string, motivo: string, previas: Record<string, FasePrevia>): Promise<number[]> {
  const cambiadas: number[] = [];
  for (const [n, antes] of Object.entries(previas)) {
    const fase = Number(n);
    try {
      const r = await sb.from("project_phases").select("status, notes").eq("project_id", proyectoId).eq("phase", fase).limit(1);
      const f = (r.data as FasePrevia[] | null)?.[0];
      if (f?.status !== "no_aplica" || (f.notes ?? "").trim() !== motivo.trim()) continue;
      const u = await sb.from("project_phases").update({ status: antes.status, notes: antes.notes })
        .eq("project_id", proyectoId).eq("phase", fase).select("phase");
      if (!u.error && (u.data as unknown[] | null)?.length) cambiadas.push(fase);
    } catch {
      /* La base decide quién marca fases. */
    }
  }
  return cambiadas;
}
