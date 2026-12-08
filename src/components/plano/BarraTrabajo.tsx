// Herramientas del trabajo en el mapa: columna a la izquierda del mapa en computadora; fila al alcance del
// pulgar en teléfono (botones de 44 px o más).
import type React from "react";
import { ACCIONES_TRABAJO, accionActiva, type AccionTrabajo } from "@/lib/plano/trabajoMapa";
import type { HerramientaMapa } from "./MapaInmuebles";

interface Props {
  herramienta: HerramientaMapa;
  vertical: boolean;
  onAccion: (a: AccionTrabajo) => void;
  className?: string;
  style?: React.CSSProperties;
}

export function BarraTrabajo({ herramienta, vertical, onAccion, className = "", style }: Props) {
  const activa = accionActiva(herramienta);
  return (
    <div
      role="toolbar"
      aria-label="Herramientas del mapa"
      aria-orientation={vertical ? "vertical" : "horizontal"}
      style={style}
      className={`flex gap-1 rounded-xl border border-pn-borde bg-white/95 p-1 shadow-lg backdrop-blur ${vertical ? "flex-col" : "flex-row"} ${className}`}
    >
      {ACCIONES_TRABAJO.map(({ id, etiqueta, icono: Icono }) => {
        const sel = activa === id && id !== "ubicacion";
        return (
          <button
            key={id}
            type="button"
            aria-label={etiqueta}
            title={etiqueta}
            aria-pressed={id === "ubicacion" ? undefined : sel}
            onClick={() => onAccion(id)}
            className={`flex h-11 w-11 items-center justify-center rounded-lg transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-pn-navy ${
              sel ? "bg-pn-navy text-white" : "text-pn-texto hover:bg-pn-calido"
            }`}
          >
            <Icono className="h-5 w-5" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
