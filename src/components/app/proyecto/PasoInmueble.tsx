// Paso 2: inmuebles y planos del proyecto. Lista los inmuebles ligados al
// proyecto (los de este navegador y los guardados en la base) y abre el módulo
// Inmuebles y sedes ya filtrado por el proyecto para dibujar o editar el plano.
import { Link } from "react-router-dom";
import { Building2, ExternalLink, Plus } from "lucide-react";
import { Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import type { Inmueble } from "@/lib/plano/inmuebles";
import { rutaInmuebles } from "./inmuebles";
import type { Sede } from "@/lib/mdesr";

const niveles = (i: Inmueble) => {
  const n = i.croquis?.niveles?.length ?? 0;
  return n ? `${n} nivel${n === 1 ? "" : "es"} de croquis` : "sin croquis";
};

export function PasoInmueble({ proyectoId, inmuebles, sede, volver }: { proyectoId: string; inmuebles: Inmueble[]; sede: Sede | null; volver?: string }) {
  const liga = "inline-flex items-center gap-1 text-[13px] font-semibold text-pn-navy hover:underline";
  return (
    <Tarjeta titulo="Inmuebles y planos del proyecto"
      descripcion="Ubicación, predio, colindancias, croquis por nivel y hallazgos en el plano. Se dibujan en Inmuebles y sedes; aquí ves los del proyecto."
      acciones={<Link to={rutaInmuebles(proyectoId, undefined, volver)} className={liga}><Plus className="h-3.5 w-3.5" /> Agregar o editar en Inmuebles y sedes</Link>}>
      {sede && (
        <p className="mb-3 text-[13px] text-pn-sub">
          Sede del diagnóstico: <span className="text-pn-texto">{[sede.name, sede.municipality, sede.state].filter(Boolean).join(", ")}</span>
        </p>
      )}
      {inmuebles.length === 0 ? (
        <Vacio texto="Este proyecto todavía no tiene inmuebles con plano. Agrégalo en Inmuebles y sedes y elige este proyecto en sus datos." />
      ) : (
        <ul className="divide-y divide-pn-borde">
          {inmuebles.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
              <div className="flex min-w-0 items-start gap-2">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-pn-acero" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="font-medium text-pn-texto">{i.nombre || "Inmueble sin nombre"}</div>
                  <div className="text-[12px] text-pn-sub">
                    {[i.municipio, i.perimetro.length >= 3 ? "predio trazado" : "sin predio", niveles(i), (i.hallazgos?.length ?? 0) ? `${i.hallazgos!.length} hallazgos en plano` : null, i.nube ? "guardado en la base" : "solo en este navegador"]
                      .filter(Boolean).join(" · ")}
                  </div>
                </div>
              </div>
              <Link to={rutaInmuebles(proyectoId, i.id, volver)} className={liga}>Abrir plano <ExternalLink className="h-3 w-3" aria-hidden="true" /></Link>
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
