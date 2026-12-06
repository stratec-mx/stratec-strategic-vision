// Inspecciones y diagnósticos (M-DESR): listado de diagnósticos y, con
// ?diagnostico=, el expediente con sus pestañas (ficha, cuestionario, PESTEL,
// amenazas y escenarios, hallazgos, percepción, evidencias y flujo). Tablas del
// script 10 y biblioteca del 15; la RLS decide qué ve y qué cambia cada quien.
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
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
import {
  MENSAJE_FALTA_10, MENSAJE_SIN_EXTRAS, cargarExpediente, motivoCandado, perfilDe, puedePreparar, type Expediente,
} from "@/lib/mdesr";

export default function Inspecciones() {
  const ctx = useContextoMdesr();
  const [diagnostico, setDiagnostico] = useDiagnosticoEnUrl();
  if (diagnostico && !ctx.falta10) {
    return <Detalle ctx={ctx} id={diagnostico} onVolver={() => setDiagnostico(null)} />;
  }
  return <Listado ctx={ctx} onElegir={(id) => setDiagnostico(id)} />;
}

const PESTANAS = [
  { id: "ficha", label: "Ficha" },
  { id: "cuestionario", label: "Cuestionario" },
  { id: "pestel", label: "PESTEL" },
  { id: "amenazas", label: "Amenazas y escenarios" },
  { id: "hallazgos", label: "Hallazgos" },
  { id: "percepcion", label: "Percepción" },
  { id: "evidencias", label: "Evidencias" },
  { id: "flujo", label: "Flujo" },
] as const;
type IdPestana = (typeof PESTANAS)[number]["id"];

const SIN_FUNCION =
  "Puedes consultar este diagnóstico, pero no cambiarlo: para editarlo hay que estar asignado al proyecto como elaborador, apoyo de campo o consultor validador.";

function Detalle({ ctx, id, onVolver }: { ctx: ContextoMdesr; id: string; onVolver: () => void }) {
  const { sb } = ctx;
  const [exp, setExp] = useState<Expediente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [pestana, setPestana] = useState<IdPestana>("ficha");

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

  const encabezado = (
    <PageHeader
      title="Inspecciones y diagnósticos"
      actions={
        <>
          <BotonSecundario onClick={onVolver}><ArrowLeft className="h-3.5 w-3.5" /> Volver al listado</BotonSecundario>
          <BotonSecundario onClick={() => void cargar()} disabled={cargando}>
            <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar
          </BotonSecundario>
        </>
      }
    />
  );

  if (!exp) {
    return (
      <div>
        {encabezado}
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
  const items = PESTANAS.map((p) => ({ ...p, oculto: p.id === "percepcion" && !conPercepcion }));
  const activa: IdPestana = pestana === "percepcion" && !conPercepcion ? "ficha" : pestana;

  const props: PropsPestana = { exp, ctx, editable, recargar, actualizarExp };
  const recargarTodo = async () => { await Promise.all([cargar(), ctx.recargar()]); };

  return (
    <div>
      {encabezado}
      <BarraDiagnostico exp={exp} actual="inspecciones" />
      {error && <Aviso tono="rojo">{error}</Aviso>}
      {!exp.extras.columnas && <Aviso>{MENSAJE_SIN_EXTRAS}</Aviso>}
      <CandadoAviso motivo={motivo} />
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
