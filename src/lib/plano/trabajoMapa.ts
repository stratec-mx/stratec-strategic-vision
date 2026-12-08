// Reglas del trabajo sobre el mapa exterior (modo a pantalla completa, pensado para campo y teléfono).
import { Cctv, Hand, LocateFixed, Pentagon, Shapes, TriangleAlert, type LucideIcon } from "lucide-react";
import { distancia, type LngLat } from "./geo";
import type { HerramientaMapa } from "@/components/plano/MapaInmuebles";

/** Radio en el que una cámara se pega a la esquina del predio. */
export const RADIO_ESQUINA_M = 2;

/**
 * Si el punto cae a menos de `radio` metros de una esquina del predio, devuelve la esquina; si no, el punto.
 * Así una cámara en la esquina queda exacta sin tener que atinarle al vértice.
 */
export function ajustarAEsquina(p: LngLat, esquinas: LngLat[], radio = RADIO_ESQUINA_M): LngLat {
  let mejor: LngLat | null = null;
  let dMin = radio;
  for (const e of esquinas) {
    const d = distancia(p, e);
    if (d <= dMin) {
      dMin = d;
      mejor = e;
    }
  }
  return mejor ? [mejor[0], mejor[1]] : p;
}

/** Las manijas del contorno (vértices y "+") solo salen en "Editar contorno": así no estorban al poner elementos. */
export const verticesVisibles = (h: HerramientaMapa) => h === "editar";

/** Colocar un elemento lleva dos pasos en teléfono (tocar y confirmar); en computadora, un clic. */
export const colocarConConfirmacion = (esAncho: boolean) => !esAncho;

/** Herramienta que está colocando algo en el mapa (el cajón del teléfono baja mientras tanto). */
export const estaColocando = (h: HerramientaMapa) => h.startsWith("simbolo:") || h === "hallazgo";

export type AccionTrabajo = "navegar" | "camara" | "elemento" | "hallazgo" | "contorno" | "ubicacion";

export const ACCIONES_TRABAJO: { id: AccionTrabajo; etiqueta: string; icono: LucideIcon }[] = [
  { id: "navegar", etiqueta: "Mover el mapa y elegir", icono: Hand },
  { id: "camara", etiqueta: "Poner cámara", icono: Cctv },
  { id: "elemento", etiqueta: "Poner elemento", icono: Shapes },
  { id: "hallazgo", etiqueta: "Marcar hallazgo o punto vulnerable", icono: TriangleAlert },
  { id: "contorno", etiqueta: "Editar contorno", icono: Pentagon },
  { id: "ubicacion", etiqueta: "Mi ubicación", icono: LocateFixed },
];

/** Qué botón se ve activo según la herramienta del mapa. */
export function accionActiva(h: HerramientaMapa): AccionTrabajo | null {
  if (h === "navegar") return "navegar";
  if (h === "simbolo:camara") return "camara";
  if (h.startsWith("simbolo:")) return "elemento";
  if (h === "hallazgo") return "hallazgo";
  if (h === "editar" || h === "vertices") return "contorno";
  return null;
}
