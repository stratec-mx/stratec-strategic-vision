// Planes de tratamiento (M-DESR): tratamientos por escenario, recomendaciones,
// plan de mejora (inmediatas, corto plazo y seguimiento), indicadores y
// revisiones de seguimiento. Tablas del 10 y columnas del 15. Tratamientos y
// recomendaciones solo cambian con el diagnóstico en borrador; las acciones,
// indicadores y revisiones se actualizan también después de aprobar.
// El trabajo de cada diagnóstico vive en su proyecto, paso 5
// (TratamientoDiagnostico). Esta página queda sin entrada en el menú: sin
// diagnóstico muestra las acciones en seguimiento de todos los proyectos; con
// ?diagnostico= (ligas viejas) abre el paso del proyecto.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { BarraDiagnostico } from "@/components/app/mdesr/BarraDiagnostico";
import { SelectorDiagnostico } from "@/components/app/mdesr/SelectorDiagnostico";
import { Aviso, BotonSecundario, Cargando, CandadoAviso, Pestanas, Vacio } from "@/components/app/mdesr/ui";
import { useContextoMdesr, type ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { IrAlPaso } from "@/components/app/proyecto/IrAlPaso";
import type { ClaveOmision } from "@/lib/mdesr/omisiones";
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
  type Expediente,
} from "@/lib/mdesr";

/** Cada pestaña es parte del tratamiento o del seguimiento (se pueden omitir por separado). */
const PESTANAS: { id: string; label: string; parte: ClaveOmision }[] = [
  { id: "tratamientos", label: "Tratamientos por escenario", parte: "tratamiento" },
  { id: "recomendaciones", label: "Recomendaciones", parte: "tratamiento" },
  { id: "plan", label: "Plan de mejora", parte: "tratamiento" },
  { id: "indicadores", label: "Indicadores y mediciones", parte: "seguimiento" },
  { id: "seguimientos", label: "Revisiones de seguimiento", parte: "seguimiento" },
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
  const [diagId] = useDiagnosticoEnUrl();
  if (diagId) return <IrAlPaso modulo="tratamiento" diagnosticoId={diagId} />;
  return <AccionesDeTodos />;
}

/** Sin diagnóstico: acciones en seguimiento de todos los proyectos visibles. */
function AccionesDeTodos() {
  const ctx = useContextoMdesr();
  const { sb, proyectos, diagnosticos, extras, falta10, falta15 } = ctx;
  const [, setDiagId] = useDiagnosticoEnUrl();
  const codigos = Object.fromEntries(diagnosticos.map((x) => [x.id, x.code]));

  return (
    <div>
      <PageHeader
        title="Planes de tratamiento"
        description="Acciones en seguimiento de todos los proyectos que ves. Para trabajar el plan de un diagnóstico, ábrelo: te lleva al paso 5 (Tratamiento y seguimiento) de su proyecto. Solo ves los proyectos a los que estás asignado (el Administrador ve todos; con la revisión por cliente activada, el Consultor también ve los de los clientes que el Administrador le asigna)."
        actions={
          <BotonSecundario onClick={() => void ctx.recargar()} disabled={ctx.cargando}>
            <RefreshCw className={`h-3.5 w-3.5 ${ctx.cargando ? "animate-spin" : ""}`} /> Actualizar
          </BotonSecundario>
        }
      />

      {falta10 && <Aviso>{MENSAJE_FALTA_10}</Aviso>}
      {ctx.error && <Aviso tono="rojo">{ctx.error}</Aviso>}
      {falta15 && <Aviso>{MENSAJE_FALTA_15}</Aviso>}
      {!falta10 && !ctx.cargando && !ctx.error && !extras.columnas && <Aviso>{MENSAJE_SIN_EXTRAS}</Aviso>}

      {!falta10 && (
        <div className="mb-4 rounded-lg border border-pn-borde bg-white px-4 py-3">
          <SelectorDiagnostico proyectos={proyectos} diagnosticos={diagnosticos} valor={null} onCambio={setDiagId} />
        </div>
      )}

      {!falta10 && !ctx.cargando && !ctx.error && proyectos.length === 0 && (
        <div className="mb-4 rounded-lg border border-pn-borde bg-white">
          <Vacio texto="Todavía no ves ningún proyecto. Primero crea un proyecto (o pide que te asignen a uno) y después registra su diagnóstico." />
          <div className="pb-6 text-center">
            <Link to="/app/proyectos" className="text-[13px] font-semibold text-pn-navy hover:underline">Ir a Proyectos</Link>
          </div>
        </div>
      )}
      {!falta10 && !ctx.cargando && !ctx.error && proyectos.length > 0 && diagnosticos.length === 0 && (
        <div className="mb-4 rounded-lg border border-pn-borde bg-white">
          <Vacio texto="Todavía no hay diagnósticos. El plan de tratamiento parte de un diagnóstico con escenarios de riesgo: créalo primero en el paso 3 (Diagnóstico) de su proyecto." />
          <div className="pb-6 text-center">
            <Link to="/app/proyectos" className="text-[13px] font-semibold text-pn-navy hover:underline">Ir a Proyectos</Link>
          </div>
        </div>
      )}

      {!falta10 && (proyectos.length > 0 || ctx.cargando) && (
        <AccionesGlobales sb={sb} proyectos={proyectos} codigos={codigos} onElegir={(id) => setDiagId(id)} />
      )}
    </div>
  );
}

/** Plan de tratamiento y seguimiento de un diagnóstico (contenido del paso 5 del proyecto). */
export function TratamientoDiagnostico({
  ctx, id, omitidas, antesDePestanas,
}: {
  ctx: ContextoMdesr;
  id: string;
  /** Partes omitidas (tratamiento o seguimiento): sus pestañas lo indican, sin cerrarse. */
  omitidas?: ReadonlySet<ClaveOmision>;
  antesDePestanas?: (exp: Expediente, editable: boolean) => ReactNode;
}) {
  const { sb, sesion, funciones, nombres } = ctx;
  const { exp, cargando: cargandoExp, error: errorExp, cargar } = useExpediente(sb, id);
  const [pestana, setPestana] = useState("tratamientos");

  const d = exp?.diagnostico ?? null;
  const editable = !!d && puedePreparar(sesion, funciones[d.project_id] ?? [], d, exp?.proyecto ?? null);
  const seguimiento = puedeDarSeguimiento(sesion);
  const candado = d ? motivoCandado(d, exp?.proyecto ?? null) : null;
  const motivo = !d || editable ? null
    : `${candado ?? "Tu usuario puede consultar este diagnóstico, pero no prepararlo: hace falta estar asignado al proyecto como elaborador, apoyo de campo o consultor validador."}${
      seguimiento ? " Tratamientos y recomendaciones quedan en solo lectura; las acciones, indicadores y revisiones de seguimiento sí se pueden actualizar." : ""}`;

  const props: PropsSeccion | null = exp ? {
    sb, exp, sesion, editable, seguimiento, extras: exp.extras, nombres, recargar: cargar, bandas: ctx.biblioteca?.escala?.bandas,
  } : null;
  const items = PESTANAS.map((p) => ({ id: p.id, label: omitidas?.has(p.parte) ? `${p.label} (omitido)` : p.label }));

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <BotonSecundario onClick={() => void cargar()} disabled={cargandoExp}>
          <RefreshCw className={`h-3.5 w-3.5 ${cargandoExp ? "animate-spin" : ""}`} /> Actualizar
        </BotonSecundario>
      </div>
      {errorExp && <Aviso tono="rojo">{errorExp}</Aviso>}
      {!exp && cargandoExp && <Cargando texto="Cargando el diagnóstico" />}
      {exp && props && (
        <>
          <BarraDiagnostico exp={exp} actual="tratamiento" />
          <CandadoAviso motivo={motivo} />
          {antesDePestanas?.(exp, editable)}
          <Pestanas items={items} valor={pestana} onCambio={setPestana} />
          {pestana === "tratamientos" && <Tratamientos {...props} />}
          {pestana === "recomendaciones" && <Recomendaciones {...props} />}
          {pestana === "plan" && <PlanMejora {...props} />}
          {pestana === "indicadores" && <Indicadores {...props} />}
          {pestana === "seguimientos" && <Seguimientos {...props} />}
        </>
      )}
    </div>
  );
}
