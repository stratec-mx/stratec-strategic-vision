// Barra de pasos del proyecto: numerada, cada paso con su estado y siempre
// clicable (navegación libre: se puede ir a cualquier paso y regresar).
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ETIQUETA_ESTADO_PASO, PASOS, rutaPaso, type EstadoPaso, type IdPaso } from "@/lib/proyectoPasos";

const COLOR: Record<EstadoPaso, string> = {
  // Todos con contraste de 4.5:1 o más sobre blanco y sobre el fondo del paso activo.
  completo: "#287A59", en_curso: "#8A5A12", pendiente: "#5E646E", omitido: "#667085",
};

export function BarraPasos({ proyectoId, actual, estados, diagnosticoId }: {
  proyectoId: string; actual: IdPaso; estados: Record<IdPaso, EstadoPaso>; diagnosticoId: string | null;
}) {
  // En pantallas angostas la barra se desplaza: el paso abierto siempre queda a la vista.
  const activoRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    activoRef.current?.scrollIntoView?.({ inline: "center", block: "nearest" });
  }, [actual]);
  return (
    <nav aria-label="Pasos del proyecto" className="relative mb-4 rounded-lg border border-pn-borde bg-white">
      <div className="overflow-x-auto">
        <ol className="flex min-w-max">
          {PASOS.map((p) => {
            const activo = p.id === actual;
            const estado = estados[p.id];
            const color = COLOR[estado];
            return (
              <li key={p.id} className="flex-1 border-r border-pn-borde last:border-0">
                <Link ref={activo ? activoRef : undefined} to={rutaPaso(proyectoId, p.id, diagnosticoId)} aria-current={activo ? "step" : undefined}
                  aria-label={`Paso ${p.n}: ${p.label}, ${ETIQUETA_ESTADO_PASO[estado].toLowerCase()}`}
                  className={`flex items-center gap-2 px-3 py-2.5 text-[13px] hover:bg-pn-calido/60 ${activo ? "bg-pn-calido" : ""}`}>
                  <span aria-hidden="true"
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${estado === "completo" ? "text-white" : ""}`}
                    style={estado === "completo" ? { backgroundColor: color } : { border: `1.5px solid ${color}`, color }}>
                    {p.n}
                  </span>
                  {/* En celular solo el número y el estado; el nombre completo, en el paso abierto. */}
                  <span className="flex min-w-0 flex-col" aria-hidden="true">
                    <span className={`${activo ? "" : "hidden sm:inline"} whitespace-nowrap font-medium ${activo ? "text-pn-navy" : "text-pn-texto"} ${estado === "omitido" ? "line-through decoration-1" : ""}`}>
                      {p.corto}
                    </span>
                    <span className="text-[11px]" style={{ color }}>{ETIQUETA_ESTADO_PASO[estado]}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-6 rounded-r-lg bg-gradient-to-l from-white sm:hidden" />
    </nav>
  );
}
