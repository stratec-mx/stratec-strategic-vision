// "Acciones en seguimiento": todas las acciones que la RLS deja ver, con las
// vencidas primero y después por fecha compromiso.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Aviso, Cargando, Dato, Vacio } from "@/components/app/mdesr/ui";
import {
  ESTADOS_ACCION, PLAZOS, RESPONSABLES, accionVencida, cargarAccionesVisibles, esObservacion, fechaCorta, normalizarTexto,
  type Accion, type ProyectoVisible, type Recomendacion,
} from "@/lib/mdesr";
import { Barra, Etiqueta, Lista, Th } from "./comun";
import { abierta, mensajeError, ordenGlobal, type FilaAccion } from "./logica";

export function AccionesGlobales(p: {
  sb: SupabaseClient; proyectos: ProyectoVisible[]; codigos: Record<string, string>; onElegir: (assessmentId: string) => void;
}) {
  const [acciones, setAcciones] = useState<FilaAccion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [proyecto, setProyecto] = useState("");
  const [texto, setTexto] = useState("");
  const [cerradas, setCerradas] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setAcciones(await cargarAccionesVisibles(p.sb));
    } catch (e) {
      setError(mensajeError(e, "No se pudieron leer las acciones"));
    } finally {
      setCargando(false);
    }
  }, [p.sb]);
  useEffect(() => { void cargar(); }, [cargar]);

  const delProyecto = acciones.filter((a) => !proyecto || a.project_id === proyecto);
  const visibles = useMemo(() => {
    const t = normalizarTexto(texto);
    return delProyecto
      .filter((a) => cerradas || abierta(a))
      .filter((a) => !t || normalizarTexto(`${a.title} ${a.responsible_name ?? ""} ${a.recomendacion?.code ?? ""} ${a.recomendacion?.title ?? ""}`).includes(t))
      .sort(ordenGlobal);
  }, [delProyecto, texto, cerradas]);

  const nombreProyecto = (id: string) => {
    const x = p.proyectos.find((y) => y.id === id);
    return x ? `${x.code} · ${x.client_name}` : "Proyecto";
  };
  const kpi = {
    pendientes: delProyecto.filter((a) => a.status === "pendiente").length,
    enProceso: delProyecto.filter((a) => a.status === "en_proceso").length,
    vencidas: delProyecto.filter((a) => accionVencida(a)).length,
    completadas: delProyecto.filter((a) => a.status === "completada").length,
    observaciones: delProyecto.filter((a) => abierta(a) && esObservacion(a)).length,
  };
  const proyectosConAcciones = p.proyectos.filter((x) => acciones.some((a) => a.project_id === x.id));

  return (
    <div>
      <h3 className="mb-2 text-[15px] font-semibold text-pn-texto">Acciones en seguimiento</h3>
      {error && <Aviso tono="rojo">{error}</Aviso>}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Dato titulo="Pendientes">{kpi.pendientes}</Dato>
        <Dato titulo="En proceso">{kpi.enProceso}</Dato>
        <Dato titulo="Vencidas"><span className={kpi.vencidas ? "text-red-700" : undefined}>{kpi.vencidas}</span></Dato>
        <Dato titulo="Completadas">{kpi.completadas}</Dato>
        <Dato titulo="Observaciones (sin responsable o fecha)">{kpi.observaciones}</Dato>
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-pn-borde bg-white px-4 py-3">
        <div className="space-y-1">
          <Label className="text-[12px] text-pn-sub">Proyecto</Label>
          <Lista etiqueta="Filtrar por proyecto" valor={proyecto} vacio="Todos" className="w-[240px]"
            opciones={proyectosConAcciones.map((x) => ({ id: x.id, label: `${x.code} · ${x.name}` }))} onCambio={setProyecto} />
        </div>
        <div className="min-w-[200px] flex-1 space-y-1">
          <Label htmlFor="buscar-acc" className="text-[12px] text-pn-sub">Buscar</Label>
          <Input id="buscar-acc" className="h-9" placeholder="Acción, responsable o recomendación" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </div>
        <label className="flex h-9 items-center gap-2 text-[13px] text-pn-texto">
          <Checkbox checked={cerradas} onCheckedChange={(v) => setCerradas(!!v)} aria-label="Incluir completadas y canceladas" />
          Incluir completadas y canceladas
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-pn-borde bg-white">
        {cargando ? <Cargando /> : visibles.length === 0 ? (
          <Vacio texto={acciones.length
            ? "Ninguna acción coincide con los filtros."
            : "Todavía no hay acciones que puedas ver. Elige un diagnóstico arriba, agrega recomendaciones y después arma su plan de mejora."} />
        ) : (
          <table className="w-full text-[13px]">
            <Th columnas={["Acción", "Diagnóstico / recomendación", "Responsable", "Fecha compromiso", "Plazo", "Estado / avance"]} />
            <tbody>
              {visibles.map((a) => {
                const vencida = accionVencida(a);
                const diag = a.recomendacion?.assessment_id;
                return (
                  <tr key={a.id} className={`border-b border-pn-borde align-top last:border-0 ${diag ? "cursor-pointer hover:bg-pn-calido/60" : ""}`}
                    onClick={() => diag && p.onElegir(diag)}>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-pn-texto">{a.title}</div>
                      <div className="text-[11px] text-pn-sub">{nombreProyecto(a.project_id)}</div>
                      {abierta(a) && esObservacion(a) && <div className="mt-1"><Etiqueta tono="ambar">Observación</Etiqueta></div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-mono text-[12px] text-pn-texto">{diag ? p.codigos[diag] ?? "Diagnóstico" : "—"}</div>
                      <div className="text-[11px] text-pn-sub">{a.recomendacion ? `${a.recomendacion.code} · ${a.recomendacion.title}` : ""}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-pn-texto">{a.responsible_name || "Sin responsable"}</div>
                      <div className="text-[11px] text-pn-sub">{RESPONSABLES.label(a.responsible_party)}</div>
                    </td>
                    <td className={`whitespace-nowrap px-3 py-2.5 ${vencida ? "font-medium text-red-700" : "text-pn-texto"}`}>
                      {a.due_date ? fechaCorta(a.due_date) : "Sin fecha"}
                      {vencida && <div className="text-[11px]">Vencida</div>}
                    </td>
                    <td className="px-3 py-2.5 text-pn-texto">{a.recomendacion ? PLAZOS.label(a.recomendacion.term) : "—"}</td>
                    <td className="px-3 py-2.5">
                      <div className="mb-1 text-pn-texto">{ESTADOS_ACCION.label(a.status)}</div>
                      <Barra pct={a.progress_pct} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
