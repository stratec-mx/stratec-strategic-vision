// Ficha de un escenario de riesgo: datos, ligas (hallazgos, vulnerabilidades,
// controles), valoración inherente o residual e historial de evaluaciones.
// Las evaluaciones no se editan: cada una nueva deja la anterior como histórica.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle, Ban, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AYUDAS, CRITERIOS_ESCALAMIENTO, ETIQUETAS_IMPACTO, etiquetaNivel, ETIQUETAS_PROBABILIDAD, FENOMENOS, PREFIJOS, PREFIJO_SIN_DATOS_PROBABILIDAD,
  TIPOS_VULNERABILIDAD, borrar, desligar, errorMdesr, etiquetaEscalamiento, evaluarRiesgo, fechaCorta, guardarEscenario,
  ligar, minimoJustificacion, nivelDe, siguienteCodigo,
  type Banda, type Escenario, type EvaluacionRiesgo, type Expediente, type TablaLiga,
} from "@/lib/mdesr";
import { Aviso, NivelBadge } from "@/components/app/mdesr/ui";
import { BotonPrimario, Campo, Lista } from "./Campos";
import { EficaciaBadge } from "./ControlesPanel";
import { pxi, residualSinRespaldo, ultimaEficacia } from "./util";

type FormEscenario = { code: string; title: string; threat_id: string | null; cause: string; description: string; consequence: string; area_id: string | null };
type Tipo = "inherente" | "residual";
type Escala = "1" | "2" | "3" | "4" | "5";
const opcionesEje = (etiquetas: string[]) => (["1", "2", "3", "4", "5"] as Escala[]).map((v) => ({ id: v, label: `${v} · ${etiquetas[Number(v)]}` }));
const TIPOS_EVALUACION = [
  { id: "inherente" as const, label: "Inherente (sin considerar controles)" },
  { id: "residual" as const, label: "Residual (con los controles actuales)" },
];

const Seccion = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="mt-5 border-t border-pn-borde pt-4">
    <h4 className="mb-2 text-[14px] font-semibold text-pn-texto">{titulo}</h4>
    {children}
  </section>
);

export function EscenarioSheet(p: {
  sb: SupabaseClient; exp: Expediente; escenarioId: string | null; abierto: boolean; puede: boolean;
  bandas: Banda[]; nombres: Record<string, string>;
  onCerrar: () => void; onCambio: () => Promise<void> | void; onCreado: (id: string) => void;
}) {
  const { sb, exp, escenarioId, abierto, puede, bandas, nombres, onCerrar, onCambio, onCreado } = p;
  const { toast } = useToast();
  const escenario = exp.escenarios.find((e) => e.id === escenarioId) ?? null;
  const amenazas = exp.amenazas.filter((t) => t.review_status !== "descartada")
    .map((t) => ({ id: t.id, label: `${t.name} (${FENOMENOS.label(t.phenomenon)})` }));
  const areas = (exp.sede ? exp.areas.filter((a) => a.site_id === exp.sede!.id) : exp.areas).map((a) => ({ id: a.id, label: a.name }));

  const inicial = (e: Escenario | null): FormEscenario => e
    ? { code: e.code, title: e.title, threat_id: e.threat_id, cause: e.cause ?? "", description: e.description ?? "", consequence: e.consequence, area_id: e.area_id }
    : { code: siguienteCodigo(PREFIJOS.escenario, exp.escenarios.map((x) => x.code)), title: "", threat_id: null, cause: "", description: "", consequence: "", area_id: null };
  const [f, setF] = useState<FormEscenario>(() => inicial(escenario));
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<"borrar" | "descartar" | null>(null);
  // Se reinicia al cambiar de escenario.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setF(inicial(escenario)); }, [escenarioId, abierto]);

  const evaluaciones = useMemo(() => exp.evaluaciones.filter((x) => x.risk_scenario_id === escenarioId)
    .sort((a, b) => b.evaluated_at.localeCompare(a.evaluated_at)), [exp.evaluaciones, escenarioId]);
  const inherenteVigente = evaluaciones.find((x) => x.evaluation_type === "inherente" && x.is_current) ?? null;
  const residualVigente = evaluaciones.find((x) => x.evaluation_type === "residual" && x.is_current) ?? null;

  const guardarDatos = async () => {
    if (!f.title.trim()) { toast({ title: "Escribe un título concreto para el escenario.", variant: "destructive" }); return; }
    if (!f.threat_id) { toast({ title: "Elige la amenaza del escenario.", variant: "destructive" }); return; }
    if (!f.consequence.trim()) { toast({ title: "Describe la consecuencia posible.", variant: "destructive" }); return; }
    setOcupado(true);
    try {
      const id = await guardarEscenario(sb, {
        id: escenario?.id, assessment_id: exp.diagnostico.id, code: f.code.trim().toUpperCase(), title: f.title, threat_id: f.threat_id,
        cause: f.cause, description: f.description, consequence: f.consequence, area_id: f.area_id,
      });
      toast({ title: escenario ? `Escenario ${f.code} actualizado` : `Escenario ${f.code} agregado` });
      await onCambio();
      if (!escenario) onCreado(id);
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo guardar el escenario"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  const ejecutarConfirmacion = async () => {
    if (!escenario || !confirmar) return;
    setOcupado(true);
    try {
      if (confirmar === "borrar") {
        await borrar(sb, "risk_scenarios", escenario.id);
        toast({ title: `Escenario ${escenario.code} borrado` });
      } else {
        await guardarEscenario(sb, { ...escenario, review_status: "descartada" });
        toast({ title: `Escenario ${escenario.code} descartado` });
      }
      setConfirmar(null);
      onCerrar();
      await onCambio();
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo completar el cambio"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Sheet open={abierto} onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">
            {escenario ? `${escenario.code} · ${escenario.title}` : "Nuevo escenario de riesgo"}
          </SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">
            Un escenario es un hecho concreto que podría ocurrir (por ejemplo, «Intrusión fuera del horario»), con su amenaza, causa y consecuencia.
          </SheetDescription>
        </SheetHeader>

        {escenario && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-pn-sub">
            <span className="flex items-center gap-1">Inherente <NivelBadge nivel={inherenteVigente?.final_level} bandas={bandas} /></span>
            <span className="flex items-center gap-1">Residual <NivelBadge nivel={residualVigente?.final_level} bandas={bandas} /></span>
            {escenario.review_status === "descartada" && <span className="font-semibold text-red-700">Descartado</span>}
          </div>
        )}

        {/* Datos */}
        <div className="mt-4 space-y-3">
          {amenazas.length === 0 && (
            <Aviso>Este diagnóstico no tiene amenazas registradas. Primero regístralas en Inspecciones y diagnósticos, pestaña «Amenazas y escenarios».</Aviso>
          )}
          <div className="grid grid-cols-4 gap-3">
            <Campo id="e-code" etiqueta="Código">
              <Input id="e-code" className="h-9 font-mono" value={f.code} disabled={!puede} onChange={(e) => setF({ ...f, code: e.target.value })} />
            </Campo>
            <div className="col-span-3">
              <Campo id="e-title" etiqueta="Título del escenario" ayuda={AYUDAS.escenario.titulo}>
                <Input id="e-title" className="h-9" value={f.title} disabled={!puede} maxLength={200} placeholder="Ej. Intrusión fuera del horario"
                  onChange={(e) => setF({ ...f, title: e.target.value })} />
              </Campo>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Lista etiqueta="Amenaza" valor={f.threat_id} opciones={amenazas} deshabilitado={!puede} vacio="Elige la amenaza"
              onCambio={(v) => setF({ ...f, threat_id: v })} />
            <Lista etiqueta="Área" valor={f.area_id} opciones={areas} deshabilitado={!puede} vacio="Todo el inmueble" ayuda={AYUDAS.escenario.area}
              onCambio={(v) => setF({ ...f, area_id: v })} />
          </div>
          <Campo id="e-cause" etiqueta="Causa o condición que lo facilita" ayuda={AYUDAS.escenario.causa}>
            <Textarea id="e-cause" rows={2} value={f.cause} disabled={!puede} onChange={(e) => setF({ ...f, cause: e.target.value })} />
          </Campo>
          <Campo id="e-desc" etiqueta="Descripción">
            <Textarea id="e-desc" rows={2} value={f.description} disabled={!puede} onChange={(e) => setF({ ...f, description: e.target.value })} />
          </Campo>
          <Campo id="e-cons" etiqueta="Consecuencia posible" ayuda={AYUDAS.escenario.consecuencia}>
            <Textarea id="e-cons" rows={2} value={f.consequence} disabled={!puede} onChange={(e) => setF({ ...f, consequence: e.target.value })}
              placeholder="Qué pasaría con las personas, los bienes o la operación." />
          </Campo>
          {puede && (
            <div className="flex flex-wrap items-center gap-2">
              <BotonPrimario disabled={ocupado} onClick={() => void guardarDatos()}>
                {ocupado ? "Guardando…" : escenario ? "Guardar cambios" : "Agregar escenario"}
              </BotonPrimario>
              {escenario && escenario.review_status !== "descartada" && (
                evaluaciones.length ? (
                  <button type="button" className="inline-flex items-center gap-1 text-[12px] font-semibold text-red-700 hover:underline"
                    onClick={() => setConfirmar("descartar")}>
                    <Ban className="h-3.5 w-3.5" /> Descartar escenario
                  </button>
                ) : (
                  <button type="button" className="inline-flex items-center gap-1 text-[12px] font-semibold text-red-700 hover:underline"
                    onClick={() => setConfirmar("borrar")}>
                    <Trash2 className="h-3.5 w-3.5" /> Borrar escenario
                  </button>
                )
              )}
            </div>
          )}
        </div>

        {escenario && <Ligas sb={sb} exp={exp} escenario={escenario} puede={puede} onCambio={onCambio} />}
        {escenario && puede && escenario.review_status !== "descartada" && (
          <Evaluar sb={sb} exp={exp} escenario={escenario} bandas={bandas} inherente={inherenteVigente} onCambio={onCambio} />
        )}
        {escenario && (
          <Seccion titulo="Historial de evaluaciones">
            {evaluaciones.length === 0 ? (
              <p className="text-[12px] text-pn-sub">Aún no se ha valorado. Cada escenario necesita una evaluación inherente antes de enviar el diagnóstico.</p>
            ) : (
              <ul className="space-y-2">
                {evaluaciones.map((ev) => <ItemHistorial key={ev.id} ev={ev} exp={exp} bandas={bandas} nombres={nombres} />)}
              </ul>
            )}
          </Seccion>
        )}

        <AlertDialog open={!!confirmar} onOpenChange={(v) => { if (!v) setConfirmar(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirmar === "borrar" ? `¿Borrar ${escenario?.code}?` : `¿Descartar ${escenario?.code}?`}</AlertDialogTitle>
              <AlertDialogDescription>
                {confirmar === "borrar"
                  ? "Se borra el escenario y sus ligas con hallazgos, vulnerabilidades y controles."
                  : "Ya tiene evaluaciones, así que no se borra: queda como descartado, fuera de la matriz y del envío, y su historial se conserva."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction disabled={ocupado} onClick={(e) => { e.preventDefault(); void ejecutarConfirmacion(); }}>
                {confirmar === "borrar" ? "Borrar" : "Descartar"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}

// ── Ligas del escenario ─────────────────────────────────────────────────────
function Ligas(p: { sb: SupabaseClient; exp: Expediente; escenario: Escenario; puede: boolean; onCambio: () => Promise<void> | void }) {
  const { sb, exp, escenario, puede, onCambio } = p;
  const { toast } = useToast();
  const [ocupado, setOcupado] = useState(false);
  const grupos: { titulo: string; tabla: TablaLiga; ligadas: Set<string>; items: { id: string; label: string; extra?: ReactNode }[]; vacio: string }[] = [
    {
      titulo: "Hallazgos que lo sustentan", tabla: "risk_scenario_findings",
      ligadas: new Set(exp.escHallazgos.filter((l) => l.a === escenario.id).map((l) => l.b)),
      items: exp.hallazgos.filter((h) => h.review_status !== "descartada").map((h) => ({ id: h.id, label: `${h.code} · ${h.title}` })),
      vacio: "Sin hallazgos: se registran en Inspecciones y diagnósticos.",
    },
    {
      titulo: "Vulnerabilidades", tabla: "risk_scenario_vulnerabilities",
      ligadas: new Set(exp.escVulns.filter((l) => l.a === escenario.id).map((l) => l.b)),
      items: exp.vulnerabilidades.filter((v) => v.review_status !== "descartada")
        .map((v) => ({ id: v.id, label: `${v.code} · ${v.description}`, extra: <span className="text-pn-sub"> ({TIPOS_VULNERABILIDAD.label(v.vulnerability_type)})</span> })),
      vacio: "Sin vulnerabilidades: se registran con los hallazgos, en Inspecciones.",
    },
    {
      titulo: "Controles actuales", tabla: "risk_scenario_controls",
      ligadas: new Set(exp.escControles.filter((l) => l.a === escenario.id).map((l) => l.b)),
      items: exp.controles.map((c) => ({ id: c.id, label: `${c.code} · ${c.name}`, extra: <> <EficaciaBadge r={ultimaEficacia(exp.eficacias, c.id)} /></> })),
      vacio: "Sin controles: agrégalos en la sección Controles de esta página.",
    },
  ];

  const alternar = async (tabla: TablaLiga, id: string, ligada: boolean) => {
    setOcupado(true);
    try {
      if (ligada) await desligar(sb, tabla, escenario.id, id);
      else await ligar(sb, tabla, escenario.id, id);
      await onCambio();
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo cambiar la liga"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Seccion titulo="Ligas">
      <div className="grid gap-4 md:grid-cols-3">
        {grupos.map((g) => (
          <div key={g.tabla}>
            <div className="mb-1 text-[12px] font-semibold text-pn-texto">{g.titulo}</div>
            {g.items.length === 0 || (!puede && g.ligadas.size === 0) ? (
              <p className="text-[12px] text-pn-sub">{g.items.length === 0 ? g.vacio : "Sin ligas."}</p>
            ) : (
              <ul className="space-y-1">
                {g.items.map((it) => {
                  const ligada = g.ligadas.has(it.id);
                  if (!puede && !ligada) return null;
                  return (
                    <li key={it.id} className="flex items-start gap-2 text-[12px]">
                      {puede && (
                        <Checkbox className="mt-0.5" checked={ligada} disabled={ocupado} aria-label={`Ligar ${it.label}`}
                          onCheckedChange={() => void alternar(g.tabla, it.id, ligada)} />
                      )}
                      <span className="text-pn-texto">{it.label}{it.extra}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>
    </Seccion>
  );
}

// ── Evaluar ─────────────────────────────────────────────────────────────────
function Evaluar(p: {
  sb: SupabaseClient; exp: Expediente; escenario: Escenario; bandas: Banda[]; inherente: EvaluacionRiesgo | null;
  onCambio: () => Promise<void> | void;
}) {
  const { sb, exp, escenario, bandas, inherente, onCambio } = p;
  const { toast } = useToast();
  const ligados = useMemo(() => exp.escControles.filter((l) => l.a === escenario.id).map((l) => l.b), [exp.escControles, escenario.id]);
  const [tipo, setTipo] = useState<Tipo>(inherente ? "residual" : "inherente");
  const [prob, setProb] = useState<Escala | null>(null);
  const [imp, setImp] = useState<Escala | null>(null);
  const [esc, setEsc] = useState({ affects_life: false, requires_evacuation: false, structural_integrity: false, legal_compliance: false });
  const [sinDatos, setSinDatos] = useState(false);
  const [justificacion, setJustificacion] = useState("");
  const [controles, setControles] = useState<string[]>(ligados);
  const [resultado, setResultado] = useState<EvaluacionRiesgo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { setControles(ligados); }, [ligados]);

  const minimo = minimoJustificacion(tipo);
  const largo = justificacion.trim().length;
  const score = prob && imp ? Number(prob) * Number(imp) : null;
  const seleccion = controles.map((id) => ({ control_id: id, effectiveness_review_id: ultimaEficacia(exp.eficacias, id)?.id ?? null }));
  const sinRespaldo = tipo === "residual" && score !== null && residualSinRespaldo(inherente, score, seleccion, exp.eficacias);
  const tiposDisponibles = TIPOS_EVALUACION.map((t) => t.id === "residual" && !inherente ? { ...t, label: `${t.label} · primero la inherente` } : t);

  const guardar = async () => {
    if (!prob || !imp) { toast({ title: "Elige la probabilidad y el impacto.", variant: "destructive" }); return; }
    if (tipo === "residual" && !inherente) { toast({ title: "Primero registra la evaluación inherente.", variant: "destructive" }); return; }
    if (largo < minimo) {
      toast({ title: `La justificación debe tener al menos ${minimo} letras (${tipo}).`, variant: "destructive" });
      return;
    }
    setOcupado(true);
    try {
      const r = await evaluarRiesgo(sb, {
        risk_scenario_id: escenario.id, assessment_id: exp.diagnostico.id, evaluation_type: tipo,
        probability: Number(prob), impact: Number(imp), ...esc, justification: justificacion, sinDatosProbabilidad: sinDatos,
        controles: tipo === "residual" ? seleccion : [],
      });
      setResultado(r);
      toast({ title: `Evaluación ${tipo} registrada: nivel final ${etiquetaNivel(r.final_level)}` });
      setJustificacion("");
      setProb(null);
      setImp(null);
      setSinDatos(false);
      await onCambio();
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo guardar la evaluación"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Seccion titulo="Evaluar">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void guardar(); }}>
        <Lista etiqueta="Tipo de evaluación" valor={tipo} ayuda={AYUDAS.riesgo.tipo_evaluacion}
          opciones={tiposDisponibles} onCambio={(v) => { if (v && (v === "inherente" || inherente)) setTipo(v); }} />
        <div className="grid grid-cols-2 gap-3">
          <Lista etiqueta="Probabilidad" valor={prob} opciones={opcionesEje(ETIQUETAS_PROBABILIDAD)} onCambio={setProb} vacio="Elige" ayuda={AYUDAS.riesgo.probabilidad} />
          <Lista etiqueta="Impacto" valor={imp} opciones={opcionesEje(ETIQUETAS_IMPACTO)} onCambio={setImp} vacio="Elige" ayuda={AYUDAS.riesgo.impacto} />
        </div>
        <label className="flex items-start gap-2 text-[13px] text-pn-texto">
          <Checkbox className="mt-0.5" checked={sinDatos} onCheckedChange={(v) => setSinDatos(!!v)} />
          No hay datos suficientes para estimar la probabilidad
        </label>
        {sinDatos && <p className="text-[11px] text-pn-sub">La justificación se guardará con la nota: «{PREFIJO_SIN_DATOS_PROBABILIDAD.trim()}»</p>}
        <div>
          <div className="mb-1 text-[12px] text-pn-sub">Criterios de escalamiento</div>
          <div className="grid gap-1 md:grid-cols-2">
            {CRITERIOS_ESCALAMIENTO.map((c) => (
              <label key={c.id} className="flex items-start gap-2 text-[12px] text-pn-texto">
                <Checkbox className="mt-0.5" checked={esc[c.campo]} onCheckedChange={(v) => setEsc({ ...esc, [c.campo]: !!v })} />
                {c.label}
              </label>
            ))}
          </div>
        </div>
        {tipo === "residual" && (
          <div>
            <div className="mb-1 text-[12px] text-pn-sub">Controles considerados (se usa su revisión de eficacia más reciente)</div>
            {exp.controles.length === 0 ? <p className="text-[12px] text-pn-sub">No hay controles registrados.</p> : (
              <ul className="space-y-1">
                {exp.controles.map((c) => (
                  <li key={c.id} className="flex items-start gap-2 text-[12px]">
                    <Checkbox className="mt-0.5" checked={controles.includes(c.id)} aria-label={`Considerar ${c.code}`}
                      onCheckedChange={(v) => setControles(v ? [...controles, c.id] : controles.filter((x) => x !== c.id))} />
                    <span className="text-pn-texto">{c.code} · {c.name} <EficaciaBadge r={ultimaEficacia(exp.eficacias, c.id)} /></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <Campo id="ev-just" etiqueta="Justificación" ayuda={`${largo} de ${minimo} letras como mínimo`}>
          <Textarea id="ev-just" rows={3} value={justificacion} onChange={(e) => setJustificacion(e.target.value)}
            placeholder={tipo === "inherente" ? "Por qué esa probabilidad e impacto, sin considerar controles." : "Qué controles reducen el riesgo y por qué."} />
        </Campo>
        {score !== null && (
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-pn-sub">
            Puntaje {prob} × {imp} = <span className="tnum font-semibold text-pn-texto">{score}</span>
            <NivelBadge nivel={nivelDe(score, bandas)} bandas={bandas} />
            <span>La base confirma el nivel y aplica el escalamiento al guardar.</span>
          </div>
        )}
        {sinRespaldo && (
          <Aviso tono="rojo">
            <span className="inline-flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              La residual queda por debajo de la inherente y ningún control considerado tiene una eficacia parcial, adecuada o efectiva.
              Se puede guardar, pero bloqueará el envío a revisión hasta que registres la eficacia del control.
            </span>
          </Aviso>
        )}
        <BotonPrimario type="submit" disabled={ocupado}>
          {ocupado ? "Guardando…" : "Guardar evaluación"}
        </BotonPrimario>
        {resultado && (
          <div role="status" className="rounded-md border border-pn-borde bg-pn-calido px-3 py-2 text-[12px] text-pn-texto">
            Resultado de la base: nivel calculado <NivelBadge nivel={resultado.calculated_level} bandas={bandas} />, nivel final{" "}
            <NivelBadge nivel={resultado.final_level} bandas={bandas} />
            {resultado.escalation_applied?.length
              ? <div className="mt-1">Escalamiento aplicado: {resultado.escalation_applied.map(etiquetaEscalamiento).join("; ")}.</div>
              : null}
          </div>
        )}
      </form>
    </Seccion>
  );
}

function ItemHistorial({ ev, exp, bandas, nombres }: { ev: EvaluacionRiesgo; exp: Expediente; bandas: Banda[]; nombres: Record<string, string> }) {
  const ctrl = exp.evalControles.filter((x) => x.risk_evaluation_id === ev.id)
    .map((x) => exp.controles.find((c) => c.id === x.control_id)?.code).filter(Boolean);
  return (
    <li className={`rounded-md border px-3 py-2 text-[12px] ${ev.is_current ? "border-pn-navy/40" : "border-pn-borde opacity-80"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold capitalize text-pn-texto">{ev.evaluation_type}</span>
        <span className="tnum text-pn-texto">{pxi(ev)}</span>
        <NivelBadge nivel={ev.final_level} bandas={bandas} />
        {ev.final_level !== ev.calculated_level && (
          <span className="text-pn-sub">(calculado: {etiquetaNivel(ev.calculated_level)})</span>
        )}
        <span className="text-pn-sub">{fechaCorta(ev.evaluated_at)} · {nombres[ev.evaluated_by] ?? "Equipo"} · versión {ev.assessment_revision_no}</span>
        <span className={`text-[11px] font-semibold ${ev.is_current ? "text-pn-navy" : "text-pn-sub"}`}>{ev.is_current ? "Vigente" : "Histórica"}</span>
      </div>
      {ev.escalation_applied?.length ? (
        <div className="mt-1 text-pn-sub">Escalamiento: {ev.escalation_applied.map(etiquetaEscalamiento).join("; ")}</div>
      ) : null}
      {ctrl.length ? <div className="mt-1 text-pn-sub">Controles considerados: {ctrl.join(", ")}</div> : null}
      <p className="mt-1 text-pn-texto">{ev.justification}</p>
    </li>
  );
}
