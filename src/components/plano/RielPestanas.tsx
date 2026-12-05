// Pestañas del panel derecho (mapa y croquis).
// En computadora: columna de íconos junto al panel; el nombre sale al pasar el cursor. Arriba, la flecha
// dorada que oculta o muestra el panel (apunta hacia donde se moverá). En teléfono: fila con nombres.
import type { LucideIcon } from "lucide-react";
import { BotonPanel } from "./BotonesPanel";

export interface Pestana<T extends string> {
  id: T;
  etiqueta: string;
  icono: LucideIcon;
  cuenta?: number;
}

interface Props<T extends string> {
  pestanas: Pestana<T>[];
  activa: T;
  /** El panel está a la vista. */
  abierto: boolean;
  /** Elige una pestaña y abre el panel. */
  elegir: (id: T) => void;
  /** Oculta o muestra el panel. */
  alternar: (abrir: boolean) => void;
}

/** Columna de íconos (solo en pantallas anchas). */
export function RielPestanas<T extends string>({ pestanas, activa, abierto, elegir, alternar }: Props<T>) {
  return (
    <nav aria-label="Secciones del panel" className="z-20 hidden shrink-0 flex-col items-center gap-1 self-start rounded-md border border-pn-borde bg-white p-1 shadow-sm lg:flex">
      <BotonPanel
        direccion={abierto ? "derecha" : "izquierda"}
        etiqueta={abierto ? "Ocultar el panel" : "Mostrar el panel"}
        onClick={() => alternar(!abierto)}
        className="my-1"
      />
      <div role="tablist" aria-orientation="vertical" className="flex flex-col gap-1">
        {pestanas.map((p) => {
          const sel = abierto && p.id === activa;
          const Icono = p.icono;
          return (
            <div key={p.id} className="group relative">
              <button
                type="button"
                role="tab"
                aria-selected={sel}
                aria-label={p.etiqueta}
                onClick={() => (sel ? alternar(false) : elegir(p.id))}
                className={`relative flex h-10 w-10 items-center justify-center rounded-md transition-colors ${sel ? "bg-pn-navy text-white" : "text-pn-texto hover:bg-pn-calido"}`}
              >
                <Icono className="h-[18px] w-[18px]" aria-hidden />
                {!!p.cuenta && (
                  <span className={`absolute -right-0.5 -top-0.5 min-w-[16px] rounded-full px-1 text-[10px] font-semibold leading-4 tnum ${sel ? "bg-white text-pn-navy" : "bg-pn-calido text-pn-sub ring-1 ring-pn-borde"}`}>
                    {p.cuenta}
                  </span>
                )}
              </button>
              {/* Nombre: se despliega hacia el mapa al pasar el cursor o con el teclado. */}
              <span
                aria-hidden
                className="pointer-events-none absolute right-full top-1/2 mr-2 -translate-y-1/2 translate-x-1 whitespace-nowrap rounded-md bg-pn-navy px-2.5 py-1 text-[12.5px] font-medium text-white opacity-0 shadow-md transition-[opacity,transform] duration-150 group-focus-within:translate-x-0 group-focus-within:opacity-100 group-hover:translate-x-0 group-hover:opacity-100 motion-reduce:transition-none"
              >
                {p.etiqueta}
                {sel ? " · ocultar" : ""}
              </span>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

/** Fila de pestañas con nombre (teléfono y tableta). */
export function FilaPestanas<T extends string>({ pestanas, activa, elegir }: Pick<Props<T>, "pestanas" | "activa" | "elegir">) {
  return (
    <div role="tablist" aria-label="Secciones del panel" className="flex gap-1 overflow-x-auto rounded-md border border-pn-borde bg-white p-1 lg:hidden">
      {pestanas.map((p) => {
        const sel = p.id === activa;
        const Icono = p.icono;
        return (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={sel}
            onClick={() => elegir(p.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1.5 text-[13px] font-medium ${sel ? "bg-pn-navy text-white" : "text-pn-texto hover:bg-pn-calido"}`}
          >
            <Icono className="h-4 w-4" aria-hidden />
            {p.etiqueta}
            {!!p.cuenta && <span className={`rounded-full px-1.5 text-[11px] tnum ${sel ? "bg-white/20" : "bg-pn-calido text-pn-sub"}`}>{p.cuenta}</span>}
          </button>
        );
      })}
    </div>
  );
}
