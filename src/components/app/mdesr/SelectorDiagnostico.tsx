// Elegir proyecto y diagnóstico (dos listas). Muestra folio, sede y estado.
import { useEffect, useMemo, useState } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ESTADOS_DIAGNOSTICO, type DiagnosticoResumen, type ProyectoVisible } from "@/lib/mdesr";

const NINGUNO = "__ninguno__";

const etiquetaDiagnostico = (d: Pick<DiagnosticoResumen, "code" | "status" | "sede_nombre">) =>
  [d.code, d.sede_nombre, ESTADOS_DIAGNOSTICO.label(d.status)].filter(Boolean).join(" · ");

export function SelectorDiagnostico(p: {
  proyectos: ProyectoVisible[];
  diagnosticos: DiagnosticoResumen[];
  valor: string | null;
  onCambio: (id: string | null) => void;
  etiqueta?: string;
}) {
  const { proyectos, diagnosticos, valor, onCambio, etiqueta } = p;
  const elegido = diagnosticos.find((d) => d.id === valor) ?? null;
  const [proyecto, setProyecto] = useState<string | null>(elegido?.project_id ?? null);

  useEffect(() => {
    if (elegido && elegido.project_id !== proyecto) setProyecto(elegido.project_id);
    // Solo cuando cambia el diagnóstico elegido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elegido?.id]);

  // Solo proyectos con diagnósticos (y el elegido, aunque no tenga).
  const conDiagnosticos = useMemo(() => {
    const ids = new Set(diagnosticos.map((d) => d.project_id));
    return proyectos.filter((x) => ids.has(x.id) || x.id === proyecto);
  }, [proyectos, diagnosticos, proyecto]);
  const delProyecto = diagnosticos.filter((d) => d.project_id === proyecto);

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-[220px] space-y-1">
        <Label className="text-[12px] text-pn-sub">{etiqueta ?? "Proyecto"}</Label>
        <Select value={proyecto ?? NINGUNO}
          onValueChange={(v) => {
            const id = v === NINGUNO ? null : v;
            setProyecto(id);
            const ds = diagnosticos.filter((d) => d.project_id === id);
            onCambio(ds.length === 1 ? ds[0].id : null);
          }}>
          <SelectTrigger className="h-9 w-[260px]" aria-label="Proyecto"><SelectValue placeholder="Elige un proyecto" /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NINGUNO}>Todos los proyectos</SelectItem>
            {conDiagnosticos.map((x) => (
              <SelectItem key={x.id} value={x.id}>{x.code} · {x.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-[220px] space-y-1">
        <Label className="text-[12px] text-pn-sub">Diagnóstico</Label>
        <Select value={valor && delProyecto.some((d) => d.id === valor) ? valor : NINGUNO}
          onValueChange={(v) => onCambio(v === NINGUNO ? null : v)} disabled={!proyecto}>
          <SelectTrigger className="h-9 w-[300px]" aria-label="Diagnóstico">
            <SelectValue placeholder={proyecto ? "Elige un diagnóstico" : "Primero elige el proyecto"} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NINGUNO}>{delProyecto.length ? "Sin elegir" : "Este proyecto no tiene diagnósticos"}</SelectItem>
            {delProyecto.map((d) => (
              <SelectItem key={d.id} value={d.id}>{etiquetaDiagnostico(d)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
