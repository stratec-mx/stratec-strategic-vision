// Lista desplegable sobre el mapa: todo lo que hay en el exterior, agrupado por tipo y con búsqueda.
// Tocar una fila centra el mapa en el elemento y abre su ficha.
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ListTree, Search, X } from "lucide-react";
import type { Inmueble } from "@/lib/plano/inmuebles";
import { agruparElementos, type FilaLista } from "@/lib/plano/listaElementos";
import { Glifo } from "./SelectorSimbolos";

interface Props {
  inm: Inmueble;
  onElegir: (f: FilaLista) => void;
  className?: string;
}

export function ListaElementosMapa({ inm, onElegir, className = "" }: Props) {
  const [abierta, setAbierta] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const caja = useRef<HTMLDivElement>(null);
  const grupos = useMemo(() => agruparElementos(inm, busqueda), [inm, busqueda]);
  const total = inm.elementos.length + (inm.hallazgos ?? []).filter((h) => h.lng !== undefined).length;

  // Se cierra al tocar fuera o con Escape.
  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => !caja.current?.contains(e.target as Node) && setAbierta(false);
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(false);
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierta]);

  return (
    <div ref={caja} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setAbierta((a) => !a)}
        aria-expanded={abierta}
        aria-controls="lista-elementos-mapa"
        className={`flex min-h-[40px] items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-medium shadow-sm ${abierta ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto"}`}
      >
        <ListTree className="h-4 w-4" aria-hidden /> Elementos ({total})
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${abierta ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {abierta && (
        <div
          id="lista-elementos-mapa"
          role="dialog"
          aria-label="Elementos del inmueble"
          className="absolute left-0 top-full z-30 mt-1 flex max-h-[min(60vh,480px)] w-[min(300px,calc(100vw-2rem))] flex-col overflow-hidden rounded-lg border border-pn-borde bg-white shadow-xl"
        >
          <div className="flex items-center gap-1.5 border-b border-pn-borde px-2 py-1.5">
            <Search className="h-4 w-4 shrink-0 text-pn-sub" aria-hidden />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar: cámara, extintor, nota…"
              aria-label="Buscar elemento"
              className="min-w-0 flex-1 py-1.5 text-[13px] outline-none"
              autoFocus={window.matchMedia("(pointer: fine)").matches}
            />
            {busqueda && (
              <button type="button" onClick={() => setBusqueda("")} aria-label="Borrar búsqueda" className="flex h-8 w-8 items-center justify-center text-pn-sub">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="overflow-y-auto overscroll-contain py-1">
            {grupos.length === 0 && <p className="px-3 py-4 text-center text-[12.5px] text-pn-sub">{total ? "Nada coincide con la búsqueda." : "Aún no hay elementos en el mapa."}</p>}
            {grupos.map((g) => (
              <section key={g.clave} aria-label={g.etiqueta}>
                <h4 className="flex items-center gap-1.5 px-3 pb-0.5 pt-2 text-[11px] font-semibold uppercase tracking-wide text-pn-sub">
                  <Glifo tipo={g.tipo} tam={14} /> {g.etiqueta} <span className="font-normal">· {g.filas.length}</span>
                </h4>
                <ul>
                  {g.filas.map((f) => (
                    <li key={f.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onElegir(f);
                          setAbierta(false);
                        }}
                        className="flex min-h-[44px] w-full flex-col justify-center px-3 py-1 text-left hover:bg-pn-calido focus-visible:bg-pn-calido focus-visible:outline-none"
                      >
                        <span className="text-[13px] text-pn-texto">{f.texto}</span>
                        {f.detalle && <span className="truncate text-[11.5px] text-pn-sub">{f.detalle}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
