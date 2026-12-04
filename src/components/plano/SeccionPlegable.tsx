// Apartado del panel lateral que se pliega con un clic en su encabezado; el estado se recuerda.
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { usePreferencia } from "@/hooks/usePreferencia";

export function SeccionPlegable({
  id, titulo, acciones, children, className = "rounded-md border border-pn-borde bg-white",
}: { id: string; titulo: ReactNode; acciones?: ReactNode; children: ReactNode; className?: string }) {
  const [plegada, setPlegada] = usePreferencia(`plegado.${id}`, false);
  const cuerpo = `seccion-${id}`;
  return (
    <section className={className} aria-label={typeof titulo === "string" ? titulo : undefined}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button
          type="button"
          onClick={() => setPlegada((v) => !v)}
          aria-expanded={!plegada}
          aria-controls={cuerpo}
          className="-mx-1 flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 text-left text-[13px] font-semibold text-pn-texto hover:text-pn-navy"
        >
          <ChevronDown className={`h-4 w-4 shrink-0 text-pn-sub transition-transform duration-200 motion-reduce:transition-none ${plegada ? "-rotate-90" : ""}`} aria-hidden />
          <span className="truncate">{titulo}</span>
        </button>
        {acciones}
      </div>
      <div
        id={cuerpo}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${plegada ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"}`}
        // Plegado: fuera del orden de tabulación (React 18 aún no tipa el atributo inert).
        ref={(el) => el && (plegada ? el.setAttribute("inert", "") : el.removeAttribute("inert"))}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="px-3 pb-3">{children}</div>
        </div>
      </div>
    </section>
  );
}

/** Apartado fijo (sin plegar): lo usa el panel por pestañas, donde se ve uno a la vez. */
export function Apartado({ titulo, acciones, children }: { titulo?: ReactNode; acciones?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-md border border-pn-borde bg-white" aria-label={typeof titulo === "string" ? titulo : undefined}>
      {(titulo || acciones) && (
        <div className="flex items-center gap-2 px-3 pb-1 pt-2.5">
          {titulo && <h3 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-pn-texto">{titulo}</h3>}
          {acciones}
        </div>
      )}
      <div className={titulo || acciones ? "px-3 pb-3 pt-1" : "p-3"}>{children}</div>
    </section>
  );
}
