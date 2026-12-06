// Permisos de M-DESR en el panel: espejo de la RLS del 10 (y del 15) y de
// mdesr_transition_subject. Sirven para mostrar u ocultar botones; la última
// palabra la tiene la base.
import type { Capability } from "@/lib/capabilities";
import { ESTADOS_DIAGNOSTICO } from "./catalogos";
import type { AccionFlujo, Diagnostico, ProyectoVisible, Sesion } from "./tipos";

export const esAdmin = (s: Sesion) => s.roles.includes("admin");

const alguna = (funciones: readonly string[], buscadas: readonly string[]) => funciones.some((f) => buscadas.includes(f));

/** Alta de diagnóstico: prepare y (admin con el 15, o elaborador o consultor validador del proyecto). */
export function puedeCrearDiagnostico(s: Sesion, funciones: readonly string[]): boolean {
  return s.hasCapability("mdesr.prepare") && (esAdmin(s) || alguna(funciones, ["elaborador", "consultor_validador"]));
}

/** Editar contenido (mdesr_can_prepare): borrador, proyecto activo, prepare y función o admin. */
export function puedePreparar(
  s: Sesion, funciones: readonly string[], d: Pick<Diagnostico, "status">, p: Pick<ProyectoVisible, "status"> | null,
): boolean {
  return d.status === "borrador" && p?.status === "activo" && s.hasCapability("mdesr.prepare")
    && (esAdmin(s) || alguna(funciones, ["elaborador", "apoyo_campo", "consultor_validador"]));
}

/** Por qué el contenido no se puede editar (null = el estado lo permite). */
export function motivoCandado(d: Pick<Diagnostico, "status">, p: Pick<ProyectoVisible, "status"> | null): string | null {
  if (d.status === "cerrado") return "El diagnóstico está cerrado: ya no admite cambios.";
  if (d.status === "rechazado") return "El diagnóstico fue rechazado: ya no admite cambios.";
  if (!p || p.status !== "activo") return "El proyecto no está activo: para cambiar el diagnóstico, el proyecto debe estar en estado Activo.";
  if (d.status === "borrador") return null;
  if (d.status === "devuelto") return "El diagnóstico está Devuelto: usa «Abrir corrección» para regresarlo a borrador y hacer los cambios.";
  return `El diagnóstico está ${ESTADOS_DIAGNOSTICO.label(d.status)}: para cambiarlo hay que reabrirlo como versión nueva.`;
}

/** Acciones, indicadores, seguimientos y evidencias de cierre (sin candado de estado). */
export const puedeDarSeguimiento = (s: Sesion) => s.hasCapability("mdesr.prepare");
/** Comentarios de revisión. */
export const puedeComentar = (s: Sesion) => s.hasCapability("mdesr.comment");

/** Acciones del flujo que la persona puede intentar en el estado actual. */
export function accionesFlujo(
  s: Sesion, funciones: readonly string[], d: Pick<Diagnostico, "status">, hayRevisor: boolean,
): AccionFlujo[] {
  const cap = (c: Capability) => s.hasCapability(c);
  const adm = (c: Capability) => esAdmin(s) && cap(c);
  const fn = (...f: string[]) => alguna(funciones, f);
  const st = d.status;
  const out: AccionFlujo[] = [];

  if (st === "borrador" && (adm("mdesr.submit") || (fn("elaborador") && cap("mdesr.submit")))) out.push("enviar");
  if (st === "enviado" && (adm("mdesr.review") || (fn("revisor") && cap("mdesr.review")))) out.push("tomar_revision");
  if (st === "en_revision" && (adm("mdesr.review") || (fn("revisor") && cap("mdesr.review")))) out.push("revisar");
  if (["en_revision", "revisado", "validado"].includes(st)
      && (adm("mdesr.return_for_correction") || (fn("revisor", "consultor_validador") && cap("mdesr.return_for_correction")))) out.push("devolver");
  if (st === "devuelto" && (adm("mdesr.prepare") || (fn("elaborador") && cap("mdesr.prepare")))) out.push("corregir");
  if ((st === "revisado" || (st === "enviado" && !hayRevisor))
      && (adm("mdesr.validate") || (fn("consultor_validador") && cap("mdesr.validate")))) out.push("validar");
  const basaAprobar = adm("mdesr.approve") || (fn("consultor_validador") && cap("mdesr.approve"));
  if ((st === "validado" && basaAprobar) || (adm("mdesr.approve") && ["enviado", "en_revision", "revisado"].includes(st))) out.push("aprobar");
  if (["enviado", "en_revision", "revisado", "validado"].includes(st) && adm("mdesr.reject")) out.push("rechazar");
  if (st === "aprobado" && (adm("mdesr.close") || (fn("consultor_validador") && cap("mdesr.close")))) out.push("cerrar");
  if (["enviado", "en_revision", "revisado", "validado", "aprobado"].includes(st)
      && (adm("mdesr.prepare") || (fn("elaborador") && cap("mdesr.prepare"))
          || adm("mdesr.validate") || (fn("consultor_validador") && cap("mdesr.validate")))) out.push("reabrir");
  return out;
}
