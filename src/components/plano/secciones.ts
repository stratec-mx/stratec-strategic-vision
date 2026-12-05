// Secciones del panel derecho: el mapa (exterior) y el croquis interior. Se ve una a la vez.
import { ClipboardList, Fence, Layers, LayoutGrid, MapPin, MousePointer2, Pentagon, Settings2, Shapes, TriangleAlert, type LucideIcon } from "lucide-react";

export type SeccionExterior = "datos" | "ubicacion" | "predio" | "colindancias" | "elementos" | "hallazgos";
export const SECCIONES_EXTERIOR: { id: SeccionExterior; etiqueta: string; icono: LucideIcon }[] = [
  { id: "datos", etiqueta: "Datos", icono: ClipboardList },
  { id: "ubicacion", etiqueta: "Ubicación", icono: MapPin },
  { id: "predio", etiqueta: "Predio", icono: Pentagon },
  { id: "colindancias", etiqueta: "Colindancias", icono: Fence },
  { id: "elementos", etiqueta: "Elementos", icono: Shapes },
  { id: "hallazgos", etiqueta: "Hallazgos", icono: TriangleAlert },
];

export type SeccionCroquis = "niveles" | "seleccion" | "espacios" | "opciones";
export const SECCIONES_CROQUIS: { id: SeccionCroquis; etiqueta: string; icono: LucideIcon }[] = [
  { id: "niveles", etiqueta: "Niveles", icono: Layers },
  { id: "seleccion", etiqueta: "Lo elegido", icono: MousePointer2 },
  { id: "espacios", etiqueta: "Espacios", icono: LayoutGrid },
  { id: "opciones", etiqueta: "Opciones de dibujo", icono: Settings2 },
];
