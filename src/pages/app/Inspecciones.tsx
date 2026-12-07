// Inspecciones y diagnósticos (M-DESR). El trabajo de cada diagnóstico vive
// ahora en su proyecto, paso 3 (/app/proyectos/:id/diagnostico). Esta página
// queda sin entrada en el menú: sin ?diagnostico= muestra el listado de todos
// los diagnósticos visibles; con ?diagnostico= (ligas viejas) abre el paso del
// proyecto. ExpedienteDiagnostico es el contenido del paso: ficha,
// cuestionario, PESTEL, amenazas y escenarios, hallazgos, percepción,
// evidencias y flujo. Tablas del script 10 y biblioteca del 15; la RLS decide.
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { BarraDiagnostico } from "@/components/app/mdesr/BarraDiagnostico";
import { useContextoMdesr, type ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { useDiagnosticoEnUrl } from "@/components/app/mdesr/useDiagnosticoEnUrl";
import { Aviso, BotonSecundario, Cargando, CandadoAviso, Pestanas } from "@/components/app/mdesr/ui";
import { Listado } from "@/components/app/inspecciones/Listado";
import { PestanaFicha } from "@/components/app/inspecciones/PestanaFicha";
import { PestanaCuestionario } from "@/components/app/inspecciones/PestanaCuestionario";
import { PestanaPestel } from "@/components/app/inspecciones/PestanaPestel";
import { PestanaAmenazas } from "@/components/app/inspecciones/PestanaAmenazas";
import { PestanaHallazgos } from "@/components/app/inspecciones/PestanaHallazgos";
import { PestanaPercepcion } from "@/components/app/inspecciones/PestanaPercepcion";
import { PestanaEvidencias } from "@/components/app/inspecciones/PestanaEvidencias";
import { PestanaFlujo } from "@/components/app/inspecciones/PestanaFlujo";
import { mensajeError, type PropsPestana } from "@/components/app/inspecciones/comun";
import { IrAlPaso } from "@/components/app/proyecto/IrAlPaso";
import {
  MENSAJE_FALTA_10, MENSAJE_SIN_EXTRAS, cargarExpediente, motivoCandado, perfilDe, puedePreparar, type Expediente,
} from "@/lib/mdesr";
import type { ClaveOmision } from "@/lib/mdesr/omisiones";
import { PESTANAS_DIAGNOSTICO, type IdPestana } from "@/components/app/proyecto/pestanasDiagnostico";

export default function Inspecciones() {
  const [diagnostico] = useDiagnosticoEnUrl();
  if (diagnostico) return <IrAlPaso modulo="inspecciones" diagnosticoId={diagnostico} />;
  return <ListadoGeneral />;
}

function ListadoGeneral() {
  const ctx = useContextoMdesr();
  const [, setDiagnostico] = useDiagnosticoEnUrl();
  return <Listado ctx={ctx} onElegir={(id) => setDiagnostico(id)} />;
}

/** Pestaña que se marca como omitida cuando se omite esa parte del diagnóstico. */
const PESTANA_OMISION: Partial<Record<IdPestana, ClaveOmision>> = { pestel: "pestel", percepcion: "percepcion" };

const SIN_FUNCION =
  "Puedes consultar este diagnóstico, pero no cambiarlo: para editarlo hay que estar asignado al proyecto como elaborador, apoyo de campo o consultor validador.";

/** Expediente del diagnóstico con sus pestañas (contenido del paso 3 del proyecto). */
export function ExpedienteDiagnostico({
  ctx, id, pestana, onPestana, omitidas, alCambiar, antesDePestanas,
}: {
  ctx: ContextoMdesr;
  id: string;
  /** Pestaña abierta (si la controla la página). */
  pestana?: IdPestana;
  onPestana?: (p: IdPestana) => void;
  /** Partes omitidas: su pestaña lo indica, pero sigue abierta para consultar o capturar. */
  omitidas?: ReadonlySet<ClaveOmision>;
  /** Avisa a la página cuando el diagnóstico cambió (estado del flujo, ficha). */
  alCambiar?: () => void;
  /** Lo que va entre el encabezado del diagnóstico y las pestañas. */
  antesDePestanas?: (exp: Expediente, editable: boolean) => ReactNode;
}) {
  const { sb } = ctx;
  const [exp, setExp] = useState<Expediente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [propia, setPropia] = useState<IdPestana>("ficha");
  const pestanaActual = pestana ?? propia;
  const setPestana = (p: IdPestana) => { setPropia(p); onPestana?.(p); };

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setExp(await cargarExpediente(sb, id));
      setError(null);
    } catch (e) {
      setError(mensajeError(e, "No se pudo leer el diagnóstico"));
    } finally {
      setCargando(false);
    }
  }, [sb, id]);

  useEffect(() => { setExp(null); void cargar(); }, [cargar]);

  const recargar = useCallback(async () => {
    await cargar();
  }, [cargar]);
  const actualizarExp = useCallback((fn: (e: Expediente) => Expediente) => setExp((x) => (x ? fn(x) : x)), []);

  if (!exp) {
    return (
      <div>
        {ctx.falta10 && <Aviso>{MENSAJE_FALTA_10}</Aviso>}
        {error ? <Aviso tono="rojo">{error}</Aviso> : <Cargando />}
      </div>
    );
  }

  const d = exp.diagnostico;
  const funciones = ctx.funciones[d.project_id] ?? [];
  const editable = puedePreparar(ctx.sesion, funciones, d, exp.proyecto);
  const motivo = editable ? null : motivoCandado(d, exp.proyecto) ?? SIN_FUNCION;
  const perfil = perfilDe(d, exp.instrumentos);
  const conPercepcion = perfil.modulos.includes("percepcion_cultura") || exp.instrumentos.some((i) => i.code === "DIS-PERC");
  const items = PESTANAS_DIAGNOSTICO.map((p) => {
    const clave = PESTANA_OMISION[p.id];
    return { ...p, label: clave && omitidas?.has(clave) ? `${p.label} (omitido)` : p.label, oculto: p.id === "percepcion" && !conPercepcion };
  });
  const activa: IdPestana = pestanaActual === "percepcion" && !conPercepcion ? "ficha" : pestanaActual;

  const props: PropsPestana = { exp, ctx, editable, recargar, actualizarExp };
  const recargarTodo = async () => { await Promise.all([cargar(), ctx.recargar()]); alCambiar?.(); };

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <BotonSecundario onClick={() => void cargar()} disabled={cargando}>
          <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar diagnóstico
        </BotonSecundario>
      </div>
      <BarraDiagnostico exp={exp} actual="inspecciones" />
      {error && <Aviso tono="rojo">{error}</Aviso>}
      {!exp.extras.columnas && <Aviso>{MENSAJE_SIN_EXTRAS}</Aviso>}
      <CandadoAviso motivo={motivo} />
      {antesDePestanas?.(exp, editable)}
      <Pestanas items={items} valor={activa} onCambio={(v) => setPestana(v as IdPestana)} />
      {activa === "ficha" && <PestanaFicha {...props} recargar={recargarTodo} />}
      {activa === "cuestionario" && <PestanaCuestionario {...props} onIrHallazgos={() => setPestana("hallazgos")} />}
      {activa === "pestel" && <PestanaPestel {...props} />}
      {activa === "amenazas" && <PestanaAmenazas {...props} />}
      {activa === "hallazgos" && <PestanaHallazgos {...props} />}
      {activa === "percepcion" && <PestanaPercepcion {...props} />}
      {activa === "evidencias" && <PestanaEvidencias {...props} />}
      {activa === "flujo" && <PestanaFlujo {...props} recargar={recargarTodo} />}
    </div>
  );
}
