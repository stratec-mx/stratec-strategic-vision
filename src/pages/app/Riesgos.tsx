// Análisis de riesgos M-DESR: escala, matriz de escenarios (probabilidad ×
// impacto, inherente y residual), mapa de calor, controles y su eficacia.
// El trabajo de cada diagnóstico vive en su proyecto, paso 4
// (RiesgosDiagnostico). Esta página queda sin entrada en el menú: sin
// diagnóstico muestra todos los escenarios visibles por nivel de atención; con
// ?diagnostico= (ligas viejas) abre el paso del proyecto. Tablas del 10 y
// biblioteca del 15; la RLS limita a los asignados y el contenido solo se
// cambia con el diagnóstico en borrador.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, Plus, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/app/PageHeader";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  BANDAS_PREDETERMINADAS, MENSAJE_FALTA_10, MENSAJE_FALTA_15, MENSAJE_SIN_EXTRAS, MODULOS_ORIGEN, NIVELES,
  actualizarDiagnostico, cargarExpediente, cargarRiesgosVisibles, errorMdesr, etiquetaNivel, matrizRiesgos, motivoCandado,
  nivelMaximo, ordenarEscenarios, puedePreparar,
  type Expediente, type FilaMatriz,
} from "@/lib/mdesr";
import { useContextoMdesr, type ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { useDiagnosticoEnUrl } from "@/components/app/mdesr/useDiagnosticoEnUrl";
import { SelectorDiagnostico } from "@/components/app/mdesr/SelectorDiagnostico";
import { BarraDiagnostico } from "@/components/app/mdesr/BarraDiagnostico";
import { IrAlPaso } from "@/components/app/proyecto/IrAlPaso";
import { rutaPaso } from "@/lib/proyectoPasos";
import { Aviso, BotonSecundario, CandadoAviso, Cargando, Dato, NivelBadge, Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import { MapaCalor } from "@/components/app/riesgos/MapaCalor";
import { EscalaRiesgo } from "@/components/app/riesgos/EscalaRiesgo";
import { EscenarioSheet } from "@/components/app/riesgos/EscenarioSheet";
import { ControlesPanel } from "@/components/app/riesgos/ControlesPanel";
import { BotonPrimario } from "@/components/app/riesgos/Campos";
import { filtrarGlobal, mover, pxi, residualSinRespaldo, type FiltrosGlobal } from "@/components/app/riesgos/util";

const ligaClase = "font-semibold text-pn-navy hover:underline";

export default function Riesgos() {
  const [diagId] = useDiagnosticoEnUrl();
  if (diagId) return <IrAlPaso modulo="riesgos" diagnosticoId={diagId} />;
  return <RiesgosTodos />;
}

function RiesgosTodos() {
  const ctx = useContextoMdesr();
  const [diagId, setDiagId] = useDiagnosticoEnUrl();
  const { falta10, falta15, extras, error, cargando, proyectos, diagnosticos } = ctx;

  return (
    <div>
      <PageHeader
        title="Análisis de riesgos"
        description="Escenarios de riesgo de todos los proyectos que ves, por nivel de atención. Para valorarlos, abre el diagnóstico: te lleva al paso 4 (Riesgos) de su proyecto. Solo ves los diagnósticos de los proyectos a los que estás asignado (el Administrador ve todos; con la revisión por cliente activada, el Consultor también ve los de los clientes que el Administrador le asigna)."
        actions={
          <BotonSecundario onClick={() => void ctx.recargar()} disabled={cargando}>
            <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar
          </BotonSecundario>
        }
      />

      {falta10 && <Aviso>{MENSAJE_FALTA_10}</Aviso>}
      {falta15 && <Aviso>{MENSAJE_FALTA_15}</Aviso>}
      {error && <Aviso tono="rojo">{error}</Aviso>}
      {!falta10 && !cargando && !error && !extras.columnas && <Aviso>{MENSAJE_SIN_EXTRAS}</Aviso>}

      {!falta10 && (
        <div className="mb-4 rounded-lg border border-pn-borde bg-white px-4 py-3">
          <SelectorDiagnostico proyectos={proyectos} diagnosticos={diagnosticos} valor={diagId} onCambio={setDiagId} />
        </div>
      )}

      {cargando ? <Cargando /> : falta10 ? null : proyectos.length === 0 && !error ? (
        <Tarjeta titulo="Sin proyectos">
          <Vacio texto="Primero crea un proyecto (o pide que te asignen a uno) en Proyectos. Los riesgos se valoran dentro del diagnóstico de un proyecto." />
          <div className="pb-3 text-center text-[13px]"><Link to="/app/proyectos" className={ligaClase}>Ir a Proyectos</Link></div>
        </Tarjeta>
      ) : diagId ? (
        <IrAlPaso modulo="riesgos" diagnosticoId={diagId} />
      ) : (
        <RiesgosGlobales ctx={ctx} onElegir={setDiagId} />
      )}
    </div>
  );
}

// ═══ Sin diagnóstico: todos los escenarios visibles ═════════════════════════
function RiesgosGlobales({ ctx, onElegir }: { ctx: ContextoMdesr; onElegir: (id: string) => void }) {
  const { sb, proyectos, diagnosticos, biblioteca } = ctx;
  const [filas, setFilas] = useState<FilaMatriz[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtros, setFiltros] = useState<FiltrosGlobal>({ nivel: "todos", proyecto: "todos" });
  const bandas = biblioteca?.escala?.bandas?.length ? biblioteca.escala.bandas : BANDAS_PREDETERMINADAS;

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    cargarRiesgosVisibles(sb)
      .then((f) => { if (vivo) { setFilas(f); setError(null); } })
      .catch((e) => { if (vivo) setError(errorMdesr(e, "No se pudieron leer los riesgos")); })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [sb, diagnosticos]);

  const visibles = useMemo(() => filtrarGlobal(filas, filtros), [filas, filtros]);
  const proyectoDe = (id?: string) => proyectos.find((p) => p.id === id);
  const cuenta = (n: string | null) => filas.filter((f) => f.nivel === n).length;

  if (diagnosticos.length === 0) {
    return (
      <Tarjeta titulo="Sin diagnósticos">
        <Vacio texto="Todavía no hay diagnósticos. Créalo en el paso 3 (Diagnóstico) de su proyecto; en el paso 4 se valoran sus escenarios de riesgo." />
        <div className="pb-3 text-center text-[13px]"><Link to="/app/proyectos" className={ligaClase}>Ir a Proyectos</Link></div>
      </Tarjeta>
    );
  }

  return (
    <>
      <h3 className="mb-2 text-[15px] font-semibold text-pn-texto">Riesgos por nivel de atención</h3>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[...NIVELES].reverse().map((n) => <Dato key={n.id} titulo={n.label}>{cuenta(n.id)}</Dato>)}
        <Dato titulo="Sin evaluar">{cuenta(null)}</Dato>
      </div>
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-pn-borde bg-white px-4 py-3">
        <div className="space-y-1">
          <Label className="text-[12px] text-pn-sub">Nivel</Label>
          <Select value={filtros.nivel} onValueChange={(v) => setFiltros({ ...filtros, nivel: v as FiltrosGlobal["nivel"] })}>
            <SelectTrigger className="h-9 w-44" aria-label="Nivel"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos los niveles</SelectItem>
              {[...NIVELES].reverse().map((n) => <SelectItem key={n.id} value={n.id}>{n.label}</SelectItem>)}
              <SelectItem value="sin_evaluar">Sin evaluar</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-[12px] text-pn-sub">Proyecto</Label>
          <Select value={filtros.proyecto} onValueChange={(v) => setFiltros({ ...filtros, proyecto: v })}>
            <SelectTrigger className="h-9 w-64" aria-label="Filtrar por proyecto"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos los proyectos</SelectItem>
              {proyectos.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {error && <Aviso tono="rojo">{error}</Aviso>}
      <div className="overflow-x-auto rounded-lg border border-pn-borde bg-white">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[12px] text-pn-sub">
              {["Nivel vigente", "Escenario", "Diagnóstico", "Amenaza", "P×I inherente", "P×I residual", "Prioridad"].map((t) => (
                <th key={t} className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cargando && <tr><td colSpan={7}><Cargando /></td></tr>}
            {!cargando && visibles.length === 0 && (
              <tr><td colSpan={7}>
                <Vacio texto={filas.length
                  ? "Ningún escenario coincide con los filtros."
                  : "Aún no hay escenarios de riesgo. Elige un diagnóstico arriba para registrarlos y valorarlos."} />
              </td></tr>
            )}
            {!cargando && visibles.map((f) => {
              const p = proyectoDe(f.diagnostico?.project_id);
              return (
                <tr key={f.escenario.id} className="border-b border-pn-borde last:border-0">
                  <td className="px-3 py-2.5"><NivelBadge nivel={f.nivel} bandas={bandas} /></td>
                  <td className="px-3 py-2.5">
                    <span className="font-mono text-[12px] text-pn-sub">{f.escenario.code}</span>{" "}
                    <span className="font-medium text-pn-texto">{f.escenario.title}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    {f.diagnostico ? (
                      <button type="button" className={`${ligaClase} font-mono text-[12px]`} onClick={() => onElegir(f.diagnostico!.id)}>
                        {f.diagnostico.code}
                      </button>
                    ) : "—"}
                    {p && <div className="text-[12px] text-pn-sub">{p.client_name}</div>}
                  </td>
                  <td className="px-3 py-2.5">{f.amenaza?.name ?? "—"}</td>
                  <td className="tnum px-3 py-2.5">{pxi(f.inherente)}</td>
                  <td className="tnum px-3 py-2.5">{pxi(f.residual)}</td>
                  <td className="tnum px-3 py-2.5">{f.escenario.priority_rank ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ═══ Con diagnóstico ═════════════════════════════════════════════════════════
export function RiesgosDiagnostico({ ctx, id }: { ctx: ContextoMdesr; id: string }) {
  const { sb, sesion, funciones, biblioteca, nombres, extras } = ctx;
  const { toast } = useToast();
  const [exp, setExp] = useState<Expediente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [hoja, setHoja] = useState<{ id: string | null } | null>(null);
  const [mapa, setMapa] = useState<"inherente" | "residual">("inherente");
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const e = await cargarExpediente(sb, id, ["riesgos"]);
      setExp(e);
      setError(null);
    } catch (e) {
      setError(errorMdesr(e as { message?: string }, "No se pudo leer el diagnóstico"));
    } finally {
      setCargando(false);
    }
  }, [sb, id]);

  useEffect(() => { setCargando(true); setExp(null); void cargar(); }, [cargar]);

  const filas = useMemo(() => (exp ? matrizRiesgos(exp) : []), [exp]);

  if (cargando) return <Cargando />;
  if (error || !exp) return <Aviso tono="rojo">{error ?? "No se pudo leer el diagnóstico."}</Aviso>;

  const d = exp.diagnostico;
  const misFunciones = funciones[d.project_id] ?? [];
  const puede = puedePreparar(sesion, misFunciones, d, exp.proyecto);
  const motivo = puede ? null : motivoCandado(d, exp.proyecto)
    ?? (sesion.hasCapability("mdesr.prepare")
      ? "Solo pueden cambiar este diagnóstico el Administrador y quienes están asignados al proyecto como elaborador, apoyo de campo o consultor validador."
      : "Tu usuario puede consultar este análisis, pero no tiene la facultad de elaborar diagnósticos.");
  const escalaPropia = biblioteca?.escala ?? null;
  const bandas = escalaPropia?.bandas?.length ? escalaPropia.bandas : BANDAS_PREDETERMINADAS;
  const nivelCalculado = nivelMaximo(filas.map((f) => f.nivel));
  // Lo que hará que la base rechace el envío a revisión, para avisar desde aquí.
  const sinInherente = filas.filter((f) => !f.inherente).map((f) => f.escenario.code);
  const sinRespaldo = filas.filter((f) => f.residual && residualSinRespaldo(f.inherente, f.residual.score,
    exp.evalControles.filter((x) => x.risk_evaluation_id === f.residual!.id), exp.eficacias)).map((f) => f.escenario.code);
  const evalsMapa = filas.map((f) => (mapa === "inherente" ? f.inherente : f.residual)).filter((e): e is NonNullable<typeof e> => !!e);

  const moverFila = async (i: number, dir: -1 | 1) => {
    setOcupado(true);
    try {
      await ordenarEscenarios(sb, mover(filas, i, dir).map((f) => f.escenario.id));
      await cargar();
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo cambiar la prioridad"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  const actualizarNivel = async () => {
    setOcupado(true);
    try {
      await actualizarDiagnostico(sb, d.id, { overall_level: nivelCalculado }, extras);
      toast({ title: `Nivel general: ${etiquetaNivel(nivelCalculado)}` });
      await cargar();
      void ctx.recargar();
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo actualizar el nivel general"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      <BarraDiagnostico exp={exp} actual="riesgos" />
      <CandadoAviso motivo={motivo} />

      <Tarjeta titulo="Escala de valoración"
        descripcion={escalaPropia ? `Escala ${escalaPropia.label}. Se define antes de valorar: así todos los escenarios se miden igual.` : "Escala 5×5 predeterminada (la biblioteca del script 15 no está disponible)."}>
        <EscalaRiesgo escala={escalaPropia} />
      </Tarjeta>

      <Tarjeta titulo="Matriz de riesgos"
        descripcion="Ordenada por nivel vigente (residual si existe; si no, inherente). Dentro del mismo nivel, las flechas fijan la prioridad. Haz clic en un escenario para valorarlo."
        acciones={puede ? (
          <BotonPrimario onClick={() => setHoja({ id: null })}><Plus className="h-4 w-4" /> Nuevo escenario</BotonPrimario>
        ) : undefined}>
        {filas.length === 0 ? (
          <Vacio texto={puede
            ? (exp.amenazas.length
              ? "Aún no hay escenarios. Agrega uno con «Nuevo escenario» (por ejemplo, «Intrusión fuera del horario»)."
              : "Aún no hay escenarios. Primero registra las amenazas en el paso 3 (Diagnóstico); luego crea aquí los escenarios.")
            : "Este diagnóstico todavía no tiene escenarios de riesgo."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[12px] text-pn-sub">
                  {["Hallazgo(s)", "Escenario", "Probabilidad", "Impacto", "Control actual", "Nivel inherente", "Nivel residual", "Prioridad", "Módulo de origen"].map((t) => (
                    <th key={t} className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => {
                  const ev = f.residual ?? f.inherente;
                  const mismoArriba = i > 0 && filas[i - 1].nivel === f.nivel;
                  const mismoAbajo = i < filas.length - 1 && filas[i + 1].nivel === f.nivel;
                  return (
                    <tr key={f.escenario.id} className="border-b border-pn-borde align-top last:border-0">
                      <td className="px-3 py-2.5 font-mono text-[12px]">{f.hallazgos.length ? f.hallazgos.map((h) => h.code).join(", ") : "—"}</td>
                      <td className="px-3 py-2.5">
                        <button type="button" className="text-left" onClick={() => setHoja({ id: f.escenario.id })}>
                          <span className="font-mono text-[12px] text-pn-sub">{f.escenario.code}</span>{" "}
                          <span className="font-medium text-pn-navy hover:underline">{f.escenario.title}</span>
                        </button>
                        {f.amenaza && <div className="text-[12px] text-pn-sub">{f.amenaza.name}</div>}
                      </td>
                      <td className="tnum px-3 py-2.5">{ev ? ev.probability : "—"}{f.residual && f.inherente ? <span className="text-[11px] text-pn-sub"> (inh. {f.inherente.probability})</span> : null}</td>
                      <td className="tnum px-3 py-2.5">{ev ? ev.impact : "—"}{f.residual && f.inherente ? <span className="text-[11px] text-pn-sub"> (inh. {f.inherente.impact})</span> : null}</td>
                      <td className="px-3 py-2.5 text-[12px]">{f.controles.length ? f.controles.map((c) => `${c.code} ${c.name}`).join("; ") : "—"}</td>
                      <td className="px-3 py-2.5"><NivelBadge nivel={f.inherente?.final_level} bandas={bandas} /></td>
                      <td className="px-3 py-2.5"><NivelBadge nivel={f.residual?.final_level} bandas={bandas} /></td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="tnum mr-1">{f.escenario.priority_rank ?? "—"}</span>
                        {puede && (
                          <>
                            <button type="button" aria-label={`Subir ${f.escenario.code}`} disabled={ocupado || !mismoArriba}
                              className="rounded p-1 text-pn-sub hover:bg-pn-calido disabled:opacity-30" onClick={() => void moverFila(i, -1)}>
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button type="button" aria-label={`Bajar ${f.escenario.code}`} disabled={ocupado || !mismoAbajo}
                              className="rounded p-1 text-pn-sub hover:bg-pn-calido disabled:opacity-30" onClick={() => void moverFila(i, 1)}>
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </td>
                      <td className="px-3 py-2.5">{f.modulo ? MODULOS_ORIGEN.label(f.modulo) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {(sinInherente.length > 0 || sinRespaldo.length > 0) && (
          <div className="mt-3">
            <Aviso>
              {sinInherente.length > 0 && <div>Falta la evaluación inherente de: {sinInherente.join(", ")}. Sin ella no se puede enviar el diagnóstico a revisión.</div>}
              {sinRespaldo.length > 0 && <div>La residual queda por debajo de la inherente sin un control con eficacia parcial, adecuada o efectiva en: {sinRespaldo.join(", ")}. Registra la eficacia del control o evalúa de nuevo; si no, el envío se rechazará.</div>}
            </Aviso>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-pn-borde pt-3 text-[13px]">
          <div className="flex flex-wrap items-center gap-2 text-pn-sub">
            Nivel general registrado <NivelBadge nivel={d.overall_level} bandas={bandas} />
            <span>· nivel más alto de la matriz</span> <NivelBadge nivel={nivelCalculado} bandas={bandas} />
          </div>
          {puede && (
            <BotonSecundario disabled={ocupado || !nivelCalculado || nivelCalculado === d.overall_level} onClick={() => void actualizarNivel()}>
              Actualizar nivel general
            </BotonSecundario>
          )}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Mapa de calor"
        descripcion="Cuántos escenarios caen en cada combinación de probabilidad e impacto."
        acciones={
          <div role="group" aria-label="Tipo de evaluación del mapa" className="inline-flex overflow-hidden rounded-md border border-pn-borde">
            {(["inherente", "residual"] as const).map((t) => (
              <button key={t} type="button" aria-pressed={mapa === t} onClick={() => setMapa(t)}
                className={`h-8 px-3 text-[12px] font-medium ${mapa === t ? "bg-pn-navy text-white" : "bg-white text-pn-texto hover:bg-pn-calido"}`}>
                {t === "inherente" ? "Inherente" : "Residual"}
              </button>
            ))}
          </div>
        }>
        {evalsMapa.length === 0
          ? <Vacio texto={mapa === "inherente" ? "Aún no hay evaluaciones inherentes." : "Aún no hay evaluaciones residuales."} />
          : <MapaCalor evaluaciones={evalsMapa} bandas={bandas} titulo={`Mapa de calor ${mapa}`} />}
      </Tarjeta>

      <Tarjeta titulo="Controles"
        descripcion="Medidas que reducen la probabilidad o el impacto. Registra su eficacia: solo un control con eficacia parcial, adecuada o efectiva respalda un riesgo residual menor que el inherente.">
        <ControlesPanel sb={sb} exp={exp} puede={puede} nombres={nombres} onCambio={cargar} />
      </Tarjeta>

      <div className="mb-4 text-[13px]">
        <Link to={rutaPaso(d.project_id, "tratamiento", d.id)} className={ligaClase}>Siguiente paso: tratamiento y seguimiento</Link>
      </div>

      {hoja && (
        <EscenarioSheet sb={sb} exp={exp} escenarioId={hoja.id} abierto puede={puede} bandas={bandas} nombres={nombres}
          onCerrar={() => setHoja(null)} onCambio={cargar} onCreado={(nuevo) => setHoja({ id: nuevo })} />
      )}
    </>
  );
}
