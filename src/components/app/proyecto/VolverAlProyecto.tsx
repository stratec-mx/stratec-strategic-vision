// "Volver al proyecto (paso N: ...)" en las páginas que se abren desde un paso
// del proyecto (Inmuebles y sedes, el editor de documentos). Lee ?volver=.
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { volverAlPaso } from "@/lib/proyectoPasos";

export function VolverAlProyecto({ className = "" }: { className?: string }) {
  const [params] = useSearchParams();
  const v = volverAlPaso(params.get("volver"));
  if (!v) return null;
  return (
    <Link to={v.ruta} className={`inline-flex items-center gap-1.5 text-[13px] font-semibold text-pn-navy hover:underline ${className}`}>
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Volver al proyecto (paso {v.paso.n}: {v.paso.label})
    </Link>
  );
}
