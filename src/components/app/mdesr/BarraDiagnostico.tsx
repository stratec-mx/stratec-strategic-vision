// Encabezado del diagnóstico elegido: folio, proyecto, cliente, sede, giro,
// módulos, estado y nivel general, con ligas a los otros dos pasos del proyecto.
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { GIROS, MODULOS_INTEGRALES, perfilDe, type Expediente } from "@/lib/mdesr";
import { PASO_DE_MODULO, rutaPaso } from "@/lib/proyectoPasos";
import { EstadoDiagnosticoBadge, NivelBadge } from "./ui";

const MODULOS_PANEL = [
  { id: "inspecciones", label: "Paso 3: Diagnóstico" },
  { id: "riesgos", label: "Paso 4: Riesgos" },
  { id: "tratamiento", label: "Paso 5: Tratamiento y seguimiento" },
] as const;

export function BarraDiagnostico(p: { exp: Expediente; actual: "inspecciones" | "riesgos" | "tratamiento" }) {
  const { exp, actual } = p;
  const d = exp.diagnostico;
  const perfil = perfilDe(d, exp.instrumentos);
  const otros = MODULOS_PANEL.filter((m) => m.id !== actual);
  return (
    <div className="mb-4 rounded-lg border border-pn-borde bg-white px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[13px] font-semibold text-pn-texto">{d.code}</span>
            <EstadoDiagnosticoBadge status={d.status} />
            {d.revision_no > 1 && <span className="text-[12px] text-pn-sub">Versión {d.revision_no}</span>}
          </div>
          <div className="text-[13px] text-pn-texto">
            {exp.proyecto ? `${exp.proyecto.code} · ${exp.proyecto.name}` : "Proyecto"}
            {exp.proyecto?.client_name ? <span className="text-pn-sub"> · {exp.proyecto.client_name}</span> : null}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[12px] text-pn-sub">
            <span>Sede: {exp.sede?.name ?? (exp.extras.columnas ? "sin elegir" : "requiere el script 15")}</span>
            <span>Giro: {perfil.giro ? GIROS.label(perfil.giro) : "sin elegir"}</span>
            <span>
              Módulos: {perfil.modulos.length ? perfil.modulos.map((m) => MODULOS_INTEGRALES.label(m)).join(", ") : "solo tronco común"}
            </span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 text-[12px] text-pn-sub">
            Nivel general <NivelBadge nivel={d.overall_level} />
          </div>
          <div className="flex flex-wrap gap-3">
            {otros.map((m) => (
              <Link key={m.id} to={rutaPaso(d.project_id, PASO_DE_MODULO[m.id], d.id)} className="inline-flex items-center gap-1 text-[12px] font-semibold text-pn-navy hover:underline">
                {m.label} <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
