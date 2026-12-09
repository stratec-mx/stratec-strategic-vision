// Botones redondos del módulo de inmuebles: ocultar o mostrar paneles (dorado con flecha blanca) y borrar (rojo con papelera blanca).
import { ChevronLeft, ChevronRight, Trash2, X } from "lucide-react";

export const DORADO = "#C4A04A";

/** Círculo dorado con flecha blanca: indica hacia dónde se mueve el panel. */
export function BotonPanel({
  direccion, etiqueta, onClick, className = "",
}: { direccion: "izquierda" | "derecha"; etiqueta: string; onClick: () => void; className?: string }) {
  const Flecha = direccion === "izquierda" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      title={etiqueta}
      style={{ background: DORADO }}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white shadow-md ring-2 ring-white transition-transform duration-200 hover:scale-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pn-navy motion-reduce:transition-none ${className}`}
    >
      <Flecha className="h-5 w-5" strokeWidth={2.75} aria-hidden />
    </button>
  );
}

/** Círculo rojo con papelera blanca. */
export function BotonBorrar({
  etiqueta, onClick, disabled, title, tamano = "normal",
}: { etiqueta: string; onClick: () => void; disabled?: boolean; title?: string; tamano?: "normal" | "chico" }) {
  const chico = tamano === "chico";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={etiqueta}
      title={title ?? etiqueta}
      className={`flex shrink-0 items-center justify-center rounded-full bg-[#C0392B] text-white shadow-sm transition-[transform,background-color] duration-200 hover:scale-105 hover:bg-[#A93226] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100 motion-reduce:transition-none ${chico ? "h-7 w-7" : "h-9 w-9"}`}
    >
      <Trash2 className={chico ? "h-3.5 w-3.5" : "h-[18px] w-[18px]"} strokeWidth={2.25} aria-hidden />
    </button>
  );
}

/** X para cerrar la ficha de lo elegido (lo deselecciona). */
export function BotonCerrarFicha({ etiqueta = "Cerrar ficha", onClick }: { etiqueta?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      title={`${etiqueta} (Esc)`}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-pn-sub hover:bg-pn-calido hover:text-pn-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-pn-navy"
    >
      <X className="h-4 w-4" strokeWidth={2.5} aria-hidden />
    </button>
  );
}
