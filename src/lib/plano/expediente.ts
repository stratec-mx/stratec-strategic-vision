// Evidencia del plano ligada al diagnóstico del proyecto: si el inmueble tiene proyecto y el proyecto
// tiene diagnóstico, cada foto se anexa también al expediente (tabla evidence). Si no, queda en el equipo.
import { createContext, useContext } from "react";

export type EstadoExpediente =
  | { estado: "sin_proyecto" }
  | { estado: "buscando" }
  | { estado: "sin_diagnostico" }
  | { estado: "error" }
  | { estado: "listo"; codigo: string; subir: (archivo: File, personas: boolean, descripcion: string) => Promise<string> };

export const ExpedienteContexto = createContext<EstadoExpediente | null>(null);
export const useExpediente = () => useContext(ExpedienteContexto);

/** Frase corta para la ficha: a dónde va la evidencia. */
export function avisoExpediente(e: EstadoExpediente | null): { texto: string; alerta: boolean } | null {
  if (!e || e.estado === "buscando") return null;
  if (e.estado === "listo") return { texto: `Se anexa también al expediente del diagnóstico ${e.codigo}.`, alerta: false };
  if (e.estado === "sin_proyecto")
    return { texto: "Este inmueble no está ligado a un diagnóstico: la evidencia queda en este equipo. Elige su proyecto en Datos para anexarla al expediente.", alerta: true };
  if (e.estado === "sin_diagnostico") return { texto: "El proyecto aún no tiene diagnóstico: la evidencia queda en este equipo.", alerta: true };
  return { texto: "No se pudo revisar el diagnóstico del proyecto: la evidencia queda en este equipo.", alerta: true };
}

/** El diagnóstico al que se anexa: el más reciente que siga abierto; si todos están cerrados, el más reciente. */
export function diagnosticoParaEvidencia<T extends { status: string; created_at: string }>(lista: T[]): T | null {
  const orden = [...lista].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return orden.find((d) => d.status !== "cerrado" && d.status !== "rechazado") ?? orden[0] ?? null;
}
