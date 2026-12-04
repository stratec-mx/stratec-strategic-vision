// Fondos del mapa. OpenStreetMap y satélite de Esri siempre (con o sin llave); Google solo si el
// despliegue tiene su llave. Los satélites son solo en pantalla.

import { llaveGoogle } from "./google";

export type Fondo = "osm" | "esri" | "google_sat" | "google_mapa";

/** Fondos disponibles según las llaves configuradas en el despliegue. */
export function fondosDisponibles(): { id: Fondo; etiqueta: string }[] {
  const f: { id: Fondo; etiqueta: string }[] = [{ id: "osm", etiqueta: "Mapa" }];
  if (llaveGoogle()) f.push({ id: "google_sat", etiqueta: "Google satélite" }, { id: "google_mapa", etiqueta: "Google calles" });
  f.push({ id: "esri", etiqueta: llaveGoogle() ? "Satélite Esri" : "Satélite" });
  return f;
}
