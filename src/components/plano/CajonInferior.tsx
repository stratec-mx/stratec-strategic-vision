// Panel del mapa en teléfono: cajón que sube desde abajo, encima del mapa, sin moverlo ni cambiarle el zoom.
// Tres alturas (cerrado con su resumen, media y completa); se arrastra del asa, se abre o cierra con el botón
// y con las flechas del teclado. Mientras se coloca o se mueve un elemento baja solo y luego vuelve.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { altoCajon, alternarCajon, nivelAlSoltar, nivelConTecla, nivelVisible, type NivelCajon } from "@/lib/plano/cajon";

interface Props {
  nivel: NivelCajon;
  setNivel: (n: NivelCajon) => void;
  /** Se está colocando o moviendo un elemento: el cajón baja a lo mínimo para ver el mapa. */
  plegado?: boolean;
  /** Línea que se ve con el cajón cerrado (sección y lo que hay). */
  resumen: ReactNode;
  /** Va fija arriba del contenido (p. ej. las pestañas). */
  cabecera?: ReactNode;
  children: ReactNode;
  /** Avisa el alto que tiene a la vista (para acomodar lo que va encima, como la barra de herramientas). */
  onAlto?: (px: number) => void;
}

const altoVentana = () => (typeof window === "undefined" ? 800 : window.innerHeight);

export function CajonInferior({ nivel, setNivel, plegado = false, resumen, cabecera, children, onAlto }: Props) {
  const visible = nivelVisible(nivel, plegado);
  const [alto, setAlto] = useState(() => altoCajon(visible, altoVentana()));
  const arrastre = useRef<{ y0: number; alto0: number; t: number; y: number; movio: boolean } | null>(null);
  /** Se acaba de soltar un arrastre: el clic que lo sigue no abre ni cierra. */
  const recienArrastrado = useRef(false);

  useEffect(() => {
    if (!arrastre.current) setAlto(altoCajon(visible, altoVentana()));
    const alGirar = () => setAlto(altoCajon(visible, altoVentana()));
    window.addEventListener("resize", alGirar);
    return () => window.removeEventListener("resize", alGirar);
  }, [visible]);

  useEffect(() => onAlto?.(alto), [alto, onAlto]);

  const abierto = visible !== "cerrado";
  const etiqueta = abierto ? "Ocultar panel" : "Mostrar panel";

  return (
    <section
      aria-label="Panel del inmueble"
      data-nivel={visible}
      style={{ height: alto }}
      className={`fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-2xl border-t border-pn-borde bg-white shadow-[0_-6px_24px_rgba(11,31,58,0.18)] ${arrastre.current ? "" : "transition-[height] duration-300 ease-out motion-reduce:transition-none"}`}
    >
      {/* Asa: se arrastra; con clic o Enter abre o cierra; con flechas cambia de altura. */}
      <button
        type="button"
        aria-label={etiqueta}
        title={etiqueta}
        aria-expanded={abierto}
        className="flex w-full shrink-0 touch-none select-none flex-col items-center gap-1 px-3 pb-2 pt-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pn-navy"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          arrastre.current = { y0: e.clientY, alto0: alto, t: e.timeStamp, y: e.clientY, movio: false };
        }}
        onPointerMove={(e) => {
          const a = arrastre.current;
          if (!a) return;
          if (Math.abs(e.clientY - a.y0) > 4) a.movio = true;
          a.t = e.timeStamp;
          a.y = e.clientY;
          setAlto(Math.min(altoCajon("completo", altoVentana()), Math.max(altoCajon("cerrado", altoVentana()), a.alto0 + (a.y0 - e.clientY))));
        }}
        onPointerUp={(e) => {
          const a = arrastre.current;
          arrastre.current = null;
          if (!a || !a.movio) return; // fue un toque: lo atiende onClick
          recienArrastrado.current = true;
          const dt = Math.max(1, e.timeStamp - a.t + 16);
          const nuevo = nivelAlSoltar(a.alto0 + (a.y0 - e.clientY), (a.y - e.clientY) / dt, altoVentana());
          setNivel(nuevo);
          setAlto(altoCajon(nuevo, altoVentana()));
        }}
        onPointerCancel={() => {
          arrastre.current = null;
          setAlto(altoCajon(visible, altoVentana()));
        }}
        onClick={() => {
          if (recienArrastrado.current) {
            recienArrastrado.current = false;
            return;
          }
          setNivel(alternarCajon(visible));
        }}
        onKeyDown={(e) => {
          const n = nivelConTecla(visible, e.key);
          if (n) {
            e.preventDefault();
            setNivel(n);
          }
        }}
      >
        <span aria-hidden className="h-1.5 w-10 rounded-full bg-pn-borde" />
        <span className="flex w-full items-center justify-between gap-2 text-left text-[13px]">
          <span className="min-w-0 flex-1 truncate font-medium text-pn-texto">{resumen}</span>
          {abierto ? <ChevronDown className="h-4 w-4 shrink-0 text-pn-sub" aria-hidden /> : <ChevronUp className="h-4 w-4 shrink-0 text-pn-sub" aria-hidden />}
        </span>
      </button>
      <div ref={(el) => el && (abierto ? el.removeAttribute("inert") : el.setAttribute("inert", ""))} aria-hidden={!abierto || undefined} className={`flex min-h-0 flex-1 flex-col transition-opacity duration-200 motion-reduce:transition-none ${abierto ? "opacity-100" : "opacity-0"}`}>
        {cabecera && <div className="shrink-0 px-3 pb-2">{cabecera}</div>}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(12px,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </section>
  );
}
