// Planes de tratamiento (M-DESR): tratamientos por escenario, recomendaciones,
// plan de mejora (inmediatas, corto plazo y seguimiento), indicadores y
// revisiones de seguimiento. Tablas del 10 y columnas del 15. Tratamientos y
// recomendaciones solo cambian con el diagnóstico en borrador; las acciones,
// indicadores y revisiones se actualizan también después de aprobar.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { BarraDiagnostico } from "@/components/app/mdesr/BarraDiagnostico";
import { SelectorDiagnostico } from "@/components/app/mdesr/SelectorDiagnostico";
import { Aviso, BotonSecundario, Cargando, CandadoAviso, Pestanas, Vacio } from "@/components/app/mdesr/ui";
import { useContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { useDiagnosticoEnUrl } from "@/components/app/mdesr/useDiagnosticoEnUrl";
import { AccionesGlobales } from "@/components/app/tratamiento/AccionesGlobales";
import { Indicadores } from "@/components/app/tratamiento/Indicadores";
import { PlanMejora } from "@/components/app/tratamiento/PlanMejora";
import { Recomendaciones } from "@/components/app/tratamiento/Recomendaciones";
import { Seguimientos } from "@/components/app/tratamiento/Seguimientos";
import { Tratamientos } from "@/components/app/tratamiento/Tratamientos";
import { mensajeError, type PropsSeccion } from "@/components/app/tratamiento/logica";
import {
  MENSAJE_FALTA_10, MENSAJE_FALTA_15, MENSAJE_SIN_EXTRAS, cargarExpediente, motivoCandado, puedeDarSeguimiento, puedePreparar,
  rutaModulo, type Expediente,
} from "@/lib/mdesr";

const PESTANAS = [
  { id: "tratamientos", label: "Tratamientos por escenario" },
  { id: "recomendaciones", label: "Recomendaciones" },
  { id: "plan", label: "Plan de mejora" },
  { id: "indicadores", label: "Indicadores y mediciones" },
  { id: "seguimientos", label: "Revisiones de seguimiento" },
];

/** Expediente del diagnóstico elegido (solo lo que usa Tratamiento). Recargar no desmonta la vista. */
function useExpediente(sb: PropsSeccion["sb"], id: string | null) {
  const [exp, setExp] = useState<Expediente | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const turno = useRef(0);

  const cargar = useCallback(async () => {
    const mio = ++turno.current;
    if (!id) { setExp(null); setError(null); return; }
    setCargando(true);
    try {
      const e = await cargarExpediente(sb, id, ["tratamiento"]);
      if (mio === turno.current) { setExp(e); setError(null); }
    } catch (e) {
      if (mio === turno.current) { setExp(null); setError(mensajeError(e, "No se pudo leer el diagnóstico")); }
    } finally {
      if (mio === turno.current) setCargando(false);
    }
  }, [sb, id]);

  useEffect(() => {
    setExp((x) => (x && x.diagnostico.id === id ? x : null));
    void cargar();
  }, [cargar, id]);
  return { exp, cargando, error, cargar };
}

export default function Tratamiento() {
  const ctx = useContextoMdesr();
  const { sb, sesion, proyectos, funciones, diagnosticos, extras, nombres, falta10, falta15 } = ctx;
  const [diagId, setDiagId] = useDiagnosticoEnUrl();
  const { exp, cargando: cargandoExp, error: errorExp, cargar } = useExpediente(sb, diagId);
  const [pestana, setPestana] = useState("tratamientos");

  const recargarTodo = async () => { await Promise.all([ctx.recargar(), cargar()]); };

  const d = exp?.diagnostico ?? null;
  const editable = !!d && puedePreparar(sesion, funciones[d.project_id] ?? [], d, exp?.proyecto ?? null);
  const seguimiento = puedeDarSeguimiento(sesion);
  const candado = d ? motivoCandado(d, exp?.proyecto ?? null) : null;
  const motivo = !d || editable ? null
    : `${candado ?? "Tu usuario puede consultar este diagnóstico, pero no prepararlo: hace falta estar asignado al proyecto como elaborador, apoyo de campo o consultor validador."}${
      seguimiento ? " Tratamientos y recomendaciones quedan en solo lectura; las acciones, indicadores y revisiones de seguimiento sí se pueden actualizar." : ""}`;

  const codigos = Object.fromEntries(diagnosticos.map((x) => [x.id, x.code]));
  const props: PropsSeccion | null = exp ? {
    sb, exp, sesion, editable, seguimiento, extras: exp.extras, nombres, recargar: cargar, bandas: ctx.biblioteca?.escala?.bandas,
  } : null;

  return (
    <div>
      <PageHeader
        title="Planes de tratamiento"
        description="Cómo se tratará cada riesgo del diagnóstico: recomendaciones, plan de mejora con responsables y fechas, indicadores y revisiones de seguimiento. Solo ves los proyectos a los que estás asignado (el Administrador ve todos; con la revisión por cliente activada, el Consultor también ve los de los clientes que el Administrador le asigna)."
        actions={
          <BotonSecundario onClick={() => void recargarTodo()} disabled={ctx.cargando || cargandoExp}>
            <RefreshCw className={`h-3.5 w-3.5 ${ctx.cargando || cargandoExp ? "animate-spin" : ""}`} /> Actualizar
          </BotonSecundario>
        }
      />

      {falta10 && <Aviso>{MENSAJE_FALTA_10}</Aviso>}
      {ctx.error && <Aviso tono="rojo">{ctx.error}</Aviso>}
      {falta15 && <Aviso>{MENSAJE_FALTA_15}</Aviso>}
      {!falta10 && !ctx.cargando && !ctx.error && !extras.columnas && <Aviso>{MENSAJE_SIN_EXTRAS}</Aviso>}

      {!falta10 && (
        <div className="mb-4 rounded-lg border border-pn-borde bg-white px-4 py-3">
          <SelectorDiagnostico proyectos={proyectos} diagnosticos={diagnosticos} valor={diagId} onCambio={setDiagId} />
        </div>
      )}

      {!falta10 && !ctx.cargando && !ctx.error && !diagId && proyectos.length === 0 && (
        <div className="mb-4 rounded-lg border border-pn-borde bg-white">
          <Vacio texto="Todavía no ves ningún proyecto. Primero crea un proyecto (o pide que te asignen a uno) y después registra su diagnóstico." />
          <div className="pb-6 text-center">
            <Link to="/app/proyectos" className="text-[13px] font-semibold text-pn-navy hover:underline">Ir a Proyectos</Link>
          </div>
        </div>
      )}
      {!falta10 && !ctx.cargando && !ctx.error && !diagId && proyectos.length > 0 && diagnosticos.length === 0 && (
        <div className="mb-4 rounded-lg border border-pn-borde bg-white">
          <Vacio texto="Todavía no hay diagnósticos. El plan de tratamiento parte de un diagnóstico con escenarios de riesgo: créalo primero en Inspecciones y diagnósticos." />
          <div className="pb-6 text-center">
            <Link to={rutaModulo("inspecciones")} className="text-[13px] font-semibold text-pn-navy hover:underline">Ir a Inspecciones y diagnósticos</Link>
          </div>
        </div>
      )}

      {!falta10 && !diagId && (proyectos.length > 0 || ctx.cargando) && (
        <AccionesGlobales sb={sb} proyectos={proyectos} codigos={codigos} onElegir={(id) => setDiagId(id)} />
      )}

      {diagId && (
        <>
          {errorExp && <Aviso tono="rojo">{errorExp}</Aviso>}
          {!exp && cargandoExp && <Cargando texto="Cargando el diagnóstico" />}
          {exp && props && (
            <>
              <BarraDiagnostico exp={exp} actual="tratamiento" />
              <CandadoAviso motivo={motivo} />
              <Pestanas items={PESTANAS} valor={pestana} onCambio={setPestana} />
              {pestana === "tratamientos" && <Tratamientos {...props} />}
              {pestana === "recomendaciones" && <Recomendaciones {...props} />}
              {pestana === "plan" && <PlanMejora {...props} />}
              {pestana === "indicadores" && <Indicadores {...props} />}
              {pestana === "seguimientos" && <Seguimientos {...props} />}
            </>
          )}
        </>
      )}
    </div>
  );
}
