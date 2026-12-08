// Un solo botón con flecha que despliega los tipos (de puerta, de escalera…) con su dibujito.
// Al elegir un tipo se activa la herramienta. Funciona con el dedo, el ratón y el teclado.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

interface Props<T extends string> {
  valor: T;
  opciones: readonly T[];
  etiquetas: Record<T, string>;
  /** Dibujito de cada opción; si falta, se usa `icono`. */
  iconos?: (v: T) => ReactNode;
  icono?: ReactNode;
  /** La herramienta está activa (botón oscuro). */
  activo?: boolean;
  aria: string;
  onElegir: (v: T) => void;
  className?: string;
}

export function MenuTipo<T extends string>({ valor, opciones, etiquetas, iconos, icono, activo = false, aria, onElegir, className = "" }: Props<T>) {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; arriba: boolean } | null>(null);
  const dibujo = (v: T) => iconos?.(v) ?? icono;

  // La lista se pinta fuera de la barra (que se desplaza de lado) para que no la recorte.
  useLayoutEffect(() => {
    if (!abierto || !boton.current) return;
    const r = boton.current.getBoundingClientRect();
    const arriba = r.bottom + 320 > window.innerHeight && r.top > 320;
    setPos({ left: Math.min(r.left, window.innerWidth - 248), top: arriba ? r.top - 4 : r.bottom + 4, arriba });
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!boton.current?.contains(t) && !lista.current?.contains(t)) setAbierto(false);
    };
    const cerrar = () => setAbierto(false);
    document.addEventListener("pointerdown", fuera);
    window.addEventListener("resize", cerrar);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      window.removeEventListener("resize", cerrar);
    };
  }, [abierto]);
  useEffect(() => {
    if (abierto) lista.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }, [abierto, pos]);

  const elegir = (v: T) => {
    onElegir(v);
    setAbierto(false);
    boton.current?.focus();
  };
  const tecla = (e: KeyboardEvent) => {
    const items = [...(lista.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const k = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      setAbierto(false);
      boton.current?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(k + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  };

  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-label={`${aria}: ${etiquetas[valor]}`}
        onClick={() => setAbierto((a) => !a)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAbierto(true);
          }
        }}
        className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-md border px-3 py-2 text-[13px] font-medium ${
          activo ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto hover:bg-pn-calido"
        } ${className}`}
      >
        {dibujo(valor)}
        <span className="whitespace-nowrap">{etiquetas[valor]}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${abierto ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {abierto &&
        pos &&
        createPortal(
          <ul
            ref={lista}
            role="listbox"
            aria-label={aria}
            onKeyDown={tecla}
            style={{ left: pos.left, top: pos.top, transform: pos.arriba ? "translateY(-100%)" : undefined }}
            className="fixed z-[60] max-h-[300px] w-60 overflow-y-auto rounded-lg border border-pn-borde bg-white p-1 shadow-xl"
          >
            {opciones.map((o) => (
              <li
                key={o}
                role="option"
                aria-selected={o === valor}
                tabIndex={-1}
                onClick={() => elegir(o)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    elegir(o);
                  }
                }}
                className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-[13px] outline-none focus:bg-pn-calido ${
                  o === valor ? "font-semibold text-pn-navy" : "text-pn-texto hover:bg-pn-calido"
                }`}
              >
                <span className="flex h-6 w-6 items-center justify-center text-pn-sub">{dibujo(o)}</span>
                <span className="flex-1">{etiquetas[o]}</span>
                {o === valor && <Check className="h-4 w-4" aria-hidden />}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
