// Plan de mejora: acciones agrupadas en inmediatas, corto plazo y seguimiento
// según el plazo de su recomendación. Las acciones no tienen candado de estado:
// se dan de alta y se actualizan también después de aprobar el diagnóstico.
import { useMemo, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  AYUDAS, AVISO_OBSERVACION, ESTADOS_ACCION, ESTRATEGIAS, ETIQUETA_GRUPO_PLAZO, FRECUENCIAS, PREFIJOS, RESPONSABLES,
  accionVencida, borrar, esObservacion, fechaCorta, grupoPlazo, guardarAccion, guardarIndicador, ligar, siguienteCodigo,
  subirEvidencia, urlEvidencia,
  type Accion, type Expediente, type GrupoPlazo, type Indicador,
} from "@/lib/mdesr";
import { Barra, BotonTexto, Campo, ConfirmarBorrado, Etiqueta, Lista, Th } from "./comun";
import { REQUIERE_15, indicadorDeAccion, mensajeError, tipoEvidenciaDe, type PropsSeccion } from "./logica";

const GRUPOS: GrupoPlazo[] = ["inmediatas", "corto", "seguimiento"];

const ordenAcciones = (a: Accion, b: Accion) =>
  Number(accionVencida(b)) - Number(accionVencida(a))
  || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")
  || a.title.localeCompare(b.title);

const archivosDe = (exp: Expediente, accionId: string) =>
  exp.accionEvidencias.filter((l) => l.a === accionId).map((l) => exp.evidencias.find((e) => e.id === l.b)).filter((e) => !!e);

export function PlanMejora(p: PropsSeccion) {
  const { exp, seguimiento } = p;
  const { toast } = useToast();
  const [form, setForm] = useState<{ accion?: Accion } | null>(null);
  const [aBorrar, setABorrar] = useState<Accion | null>(null);

  const termDe = (recId: string) => exp.recomendaciones.find((r) => r.id === recId)?.term ?? null;
  const grupos = useMemo(() => GRUPOS.map((g) => ({
    id: g,
    acciones: exp.acciones.filter((a) => grupoPlazo(termDe(a.recommendation_id)) === g).sort(ordenAcciones),
  })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [exp]);

  const puedeAlta = seguimiento && exp.recomendaciones.length > 0;

  return (
    <Tarjeta titulo="Plan de mejora"
      descripcion="Acciones concretas con responsable, fecha, recurso, indicador y evidencia de cierre. Se pueden actualizar también después de aprobar el diagnóstico."
      acciones={puedeAlta && (
        <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setForm({})}>
          <Plus className="mr-1 h-4 w-4" /> Nueva acción
        </Button>
      )}>
      {!exp.recomendaciones.length && (
        <Vacio texto="Cada acción nace de una recomendación. Primero agrega recomendaciones en la pestaña Recomendaciones (el diagnóstico debe estar en borrador)." />
      )}
      {exp.recomendaciones.length > 0 && !exp.acciones.length && (
        <Vacio texto={seguimiento ? "Todavía no hay acciones. Agrega la primera con «Nueva acción»." : "Este diagnóstico aún no tiene acciones en su plan de mejora."} />
      )}
      {exp.acciones.length > 0 && (
        <div className="space-y-4">
          {grupos.map((g) => (
            <div key={g.id}>
              <h4 className="mb-1.5 text-[13px] font-semibold text-pn-texto">
                {ETIQUETA_GRUPO_PLAZO[g.id]} <span className="font-normal text-pn-sub">({g.acciones.length})</span>
              </h4>
              {g.acciones.length === 0 ? (
                <p className="rounded-md border border-dashed border-pn-borde px-3 py-2 text-[12px] text-pn-sub">Sin acciones en este grupo.</p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-pn-borde">
                  <table className="w-full text-[13px]" aria-label={`Acciones: ${ETIQUETA_GRUPO_PLAZO[g.id]}`}>
                    <Th columnas={["Acción", "Responsable", "Plazo", "Recurso", "Indicador", "Evidencia de cierre", "Estado / avance", ""]} />
                    <tbody>
                      {g.acciones.map((a) => {
                        const rec = exp.recomendaciones.find((r) => r.id === a.recommendation_id);
                        const vencida = accionVencida(a);
                        const archivos = archivosDe(exp, a.id).filter((e) => e.status === "activa").length;
                        return (
                          <tr key={a.id} className="border-b border-pn-borde align-top last:border-0">
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-pn-texto">{a.title}</div>
                              <div className="text-[11px] text-pn-sub">{rec ? `${rec.code} · ${rec.title}` : "Recomendación"}</div>
                              {esObservacion(a) && <div className="mt-1"><Etiqueta tono="ambar">Observación</Etiqueta></div>}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="text-pn-texto">{a.responsible_name || "Sin responsable"}</div>
                              <div className="text-[11px] text-pn-sub">{RESPONSABLES.label(a.responsible_party)}</div>
                            </td>
                            <td className={`whitespace-nowrap px-3 py-2.5 ${vencida ? "font-medium text-red-700" : "text-pn-texto"}`}>
                              {a.due_date ? fechaCorta(a.due_date) : "Sin fecha"}
                              {vencida && <div className="text-[11px]">Vencida</div>}
                            </td>
                            <td className="px-3 py-2.5 text-pn-texto">{a.resource || "—"}</td>
                            <td className="px-3 py-2.5 text-pn-texto">{indicadorDeAccion(a, exp.indicadores) || "—"}</td>
                            <td className="px-3 py-2.5 text-pn-texto">
                              {a.closure_evidence || "—"}
                              {archivos > 0 && <div className="text-[11px] text-pn-sub">{archivos} {archivos === 1 ? "archivo" : "archivos"}</div>}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="mb-1 text-pn-texto">{ESTADOS_ACCION.label(a.status)}</div>
                              <Barra pct={a.progress_pct} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right">
                              {seguimiento && (
                                <span className="inline-flex gap-3">
                                  <BotonTexto onClick={() => setForm({ accion: a })}>Editar</BotonTexto>
                                  <BotonTexto peligro onClick={() => setABorrar(a)}>Borrar</BotonTexto>
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {form && <FormularioAccion {...p} accion={form.accion} onCerrar={() => setForm(null)} />}

      <ConfirmarBorrado abierto={!!aBorrar} titulo="¿Borrar la acción?"
        descripcion={`Se borra «${aBorrar?.title ?? ""}» del plan de mejora. Los archivos de cierre se conservan como evidencia del proyecto.`}
        onCerrar={() => setABorrar(null)}
        onConfirmar={async () => {
          try {
            await borrar(p.sb, "action_items", aBorrar!.id);
            toast({ title: "Acción borrada" });
            setABorrar(null);
            await p.recargar();
          } catch (e) {
            toast({ title: mensajeError(e, "No se pudo borrar la acción"), variant: "destructive" });
          }
        }} />
    </Tarjeta>
  );
}

type Form = {
  recommendation_id: string; treatment_id: string; title: string; description: string;
  responsible_party: Accion["responsible_party"]; responsible_name: string; due_date: string; resource: string;
  indicator_note: string; closure_evidence: string; status: Accion["status"]; progress_pct: number; verification_note: string;
};

export function FormularioAccion(p: PropsSeccion & { accion?: Accion; onCerrar: () => void }) {
  const { exp, accion: a, extras } = p;
  const { toast } = useToast();
  const [f, setF] = useState<Form>({
    recommendation_id: a?.recommendation_id ?? (exp.recomendaciones.length === 1 ? exp.recomendaciones[0].id : ""),
    treatment_id: a?.treatment_id ?? "",
    title: a?.title ?? "",
    description: a?.description ?? "",
    responsible_party: a?.responsible_party ?? "cliente",
    responsible_name: a?.responsible_name ?? "",
    due_date: a?.due_date ?? "",
    resource: a?.resource ?? "",
    indicator_note: a?.indicator_note ?? "",
    closure_evidence: a?.closure_evidence ?? "",
    status: a?.status ?? "pendiente",
    progress_pct: a?.progress_pct ?? 0,
    verification_note: a?.verification_note ?? "",
  });
  const [archivos, setArchivos] = useState<File[]>([]);
  const [datosPersonales, setDatosPersonales] = useState(false);
  const [nuevoIndicador, setNuevoIndicador] = useState<{ name: string; unit: string; target: string; frequency: Indicador["frequency"] } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const sin15 = !extras.columnas;
  const observacion = esObservacion({ responsible_name: f.responsible_name, due_date: f.due_date || null });

  const tratamientos = exp.tratamientos.map((t) => {
    const esc = exp.escenarios.find((s) => s.id === t.risk_scenario_id);
    return { id: t.id, label: `${esc?.code ?? "ESC"} · ${ESTRATEGIAS.label(t.strategy)}: ${t.description.slice(0, 60)}` };
  });
  const existentes = a ? archivosDe(exp, a.id) : [];

  const crearIndicador = async () => {
    if (!nuevoIndicador) return;
    if (!f.recommendation_id) { toast({ title: "Primero elige la recomendación de la acción.", variant: "destructive" }); return; }
    if (!nuevoIndicador.name.trim()) { toast({ title: "Escribe el nombre del indicador.", variant: "destructive" }); return; }
    const meta = nuevoIndicador.target.trim() === "" ? null : Number(nuevoIndicador.target);
    if (meta != null && !Number.isFinite(meta)) { toast({ title: "La meta debe ser un número.", variant: "destructive" }); return; }
    try {
      const code = siguienteCodigo(PREFIJOS.indicador, exp.indicadores.map((i) => i.code));
      await guardarIndicador(p.sb, {
        project_id: exp.diagnostico.project_id, code, name: nuevoIndicador.name, unit: nuevoIndicador.unit || null,
        target_value: meta, frequency: nuevoIndicador.frequency, recommendation_id: f.recommendation_id,
      });
      toast({ title: `Indicador ${code} creado y ligado a la recomendación` });
      setNuevoIndicador(null);
      await p.recargar();
    } catch (e) {
      toast({ title: mensajeError(e, "No se pudo crear el indicador"), variant: "destructive" });
    }
  };

  const verArchivo = async (path: string) => {
    try {
      window.open(await urlEvidencia(p.sb, path), "_blank", "noopener");
    } catch (e) {
      toast({ title: mensajeError(e, "No se pudo abrir el archivo"), variant: "destructive" });
    }
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.recommendation_id) { toast({ title: "Elige la recomendación de la que nace la acción.", variant: "destructive" }); return; }
    if (!f.title.trim()) { toast({ title: "Escribe la acción.", variant: "destructive" }); return; }
    setGuardando(true);
    let id: string | null = a?.id ?? null;
    try {
      id = await guardarAccion(p.sb, {
        id: a?.id, project_id: exp.diagnostico.project_id, recommendation_id: f.recommendation_id,
        treatment_id: f.treatment_id || null, title: f.title, description: f.description || null,
        responsible_party: f.responsible_party, responsible_name: f.responsible_name || null, due_date: f.due_date || null,
        status: f.status, progress_pct: f.status === "completada" ? 100 : f.progress_pct,
        completed_at: f.status === "completada" ? a?.completed_at ?? null : null,
        verification_note: f.verification_note || null,
        resource: f.resource || null, indicator_note: f.indicator_note || null, closure_evidence: f.closure_evidence || null,
      }, extras);
    } catch (err) {
      setGuardando(false);
      toast({ title: mensajeError(err, "No se pudo guardar la acción"), variant: "destructive" });
      return;
    }
    // Archivos de cierre: sin assessment_id, para no chocar con el candado del diagnóstico.
    const fallidos: string[] = [];
    for (const file of archivos) {
      try {
        const ev = await subirEvidencia(p.sb, {
          projectId: exp.diagnostico.project_id, assessmentId: null, file, evidence_type: tipoEvidenciaDe(file),
          description: `Evidencia de cierre: ${f.title.trim()}`, contains_personal_data: datosPersonales,
        });
        await ligar(p.sb, "action_item_evidence", id, ev.id);
      } catch (err) {
        fallidos.push(`${file.name}: ${mensajeError(err, "no se pudo subir")}`);
      }
    }
    setGuardando(false);
    if (fallidos.length) toast({ title: "La acción se guardó, pero hubo archivos con problema", description: fallidos.join(" · "), variant: "destructive" });
    else toast({ title: a ? "Acción actualizada" : "Acción agregada" });
    p.onCerrar();
    await p.recargar();
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) p.onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{a ? "Editar acción" : "Nueva acción"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">
            Plan de mejora del diagnóstico {exp.diagnostico.code}. El plazo de la recomendación decide el grupo (inmediatas, corto plazo o seguimiento).
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <Campo etiqueta="Recomendación">
            <Lista etiqueta="Recomendación" valor={f.recommendation_id} onCambio={(v) => cambiar("recommendation_id", v)}
              opciones={exp.recomendaciones.map((r) => ({ id: r.id, label: `${r.code} · ${r.title}` }))} />
          </Campo>
          <Campo etiqueta="Tratamiento (opcional)" ayuda={AYUDAS.accion.tratamiento}>
            <Lista etiqueta="Tratamiento" valor={f.treatment_id} onCambio={(v) => cambiar("treatment_id", v)} vacio="Sin tratamiento" opciones={tratamientos} />
          </Campo>
          <Campo etiqueta="Acción" htmlFor="a-title">
            <Input id="a-title" className="h-9" value={f.title} onChange={(e) => cambiar("title", e.target.value)} placeholder="Qué se hará, en concreto." />
          </Campo>
          <Campo etiqueta="Descripción" htmlFor="a-desc">
            <Textarea id="a-desc" rows={2} value={f.description} onChange={(e) => cambiar("description", e.target.value)} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Responsable" ayuda={AYUDAS.accion.responsable}>
              <Lista etiqueta="Responsable" valor={f.responsible_party} opciones={RESPONSABLES}
                onCambio={(v) => v && cambiar("responsible_party", v as Accion["responsible_party"])} />
            </Campo>
            <Campo etiqueta="Puesto o nombre" htmlFor="a-resp">
              <Input id="a-resp" className="h-9" value={f.responsible_name} onChange={(e) => cambiar("responsible_name", e.target.value)} placeholder="Ej. Gerente de tienda" />
            </Campo>
          </div>
          <Campo etiqueta="Fecha compromiso" htmlFor="a-fecha" ayuda={AYUDAS.accion.fecha}>
            <Input id="a-fecha" type="date" className="h-9" value={f.due_date} onChange={(e) => cambiar("due_date", e.target.value)} />
          </Campo>
          {observacion && (
            <p role="status" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">{AVISO_OBSERVACION}</p>
          )}
          <Campo etiqueta="Recurso" htmlFor="a-recurso" ayuda={sin15 ? REQUIERE_15 : AYUDAS.accion.recurso}>
            <Input id="a-recurso" className="h-9" disabled={sin15} value={f.resource} onChange={(e) => cambiar("resource", e.target.value)} />
          </Campo>
          <Campo etiqueta="Indicador" htmlFor="a-ind" ayuda={sin15 ? `${REQUIERE_15}. Puedes crear un indicador formal.` : AYUDAS.accion.indicador}>
            <Input id="a-ind" className="h-9" disabled={sin15} value={f.indicator_note} onChange={(e) => cambiar("indicator_note", e.target.value)} />
          </Campo>
          <div className="rounded-md border border-pn-borde px-3 py-2">
            {!nuevoIndicador ? (
              <BotonTexto onClick={() => setNuevoIndicador({ name: "", unit: "", target: "", frequency: "mensual" })}>Crear indicador formal</BotonTexto>
            ) : (
              <div className="space-y-3">
                <div className="text-[12px] font-semibold text-pn-texto">Indicador formal (queda ligado a la recomendación)</div>
                <Campo etiqueta="Nombre del indicador" htmlFor="i-nombre">
                  <Input id="i-nombre" className="h-9" value={nuevoIndicador.name} onChange={(e) => setNuevoIndicador({ ...nuevoIndicador, name: e.target.value })} />
                </Campo>
                <div className="grid grid-cols-3 gap-3">
                  <Campo etiqueta="Unidad" htmlFor="i-unidad" ayuda={AYUDAS.indicador.unidad}>
                    <Input id="i-unidad" className="h-9" value={nuevoIndicador.unit} onChange={(e) => setNuevoIndicador({ ...nuevoIndicador, unit: e.target.value })} placeholder="%" />
                  </Campo>
                  <Campo etiqueta="Meta" htmlFor="i-meta" ayuda={AYUDAS.indicador.meta}>
                    <Input id="i-meta" className="h-9" inputMode="decimal" value={nuevoIndicador.target} onChange={(e) => setNuevoIndicador({ ...nuevoIndicador, target: e.target.value })} />
                  </Campo>
                  <Campo etiqueta="Frecuencia" ayuda={AYUDAS.indicador.frecuencia}>
                    <Lista etiqueta="Frecuencia" valor={nuevoIndicador.frequency} opciones={FRECUENCIAS}
                      onCambio={(v) => v && setNuevoIndicador({ ...nuevoIndicador, frequency: v as Indicador["frequency"] })} />
                  </Campo>
                </div>
                <div className="flex gap-2">
                  <Button type="button" className="h-8 bg-pn-navy text-[12px] hover:bg-pn-navy/90" onClick={() => void crearIndicador()}>Crear indicador</Button>
                  <Button type="button" variant="outline" className="h-8 text-[12px]" onClick={() => setNuevoIndicador(null)}>Cancelar</Button>
                </div>
              </div>
            )}
          </div>
          <Campo etiqueta="Evidencia de cierre esperada" htmlFor="a-cierre" ayuda={sin15 ? REQUIERE_15 : AYUDAS.accion.evidencia_cierre}>
            <Input id="a-cierre" className="h-9" disabled={sin15} value={f.closure_evidence} onChange={(e) => cambiar("closure_evidence", e.target.value)} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Estado">
              <Lista etiqueta="Estado" valor={f.status} opciones={ESTADOS_ACCION}
                onCambio={(v) => {
                  if (!v) return;
                  setF((x) => ({ ...x, status: v as Accion["status"], progress_pct: v === "completada" ? 100 : x.progress_pct }));
                }} />
            </Campo>
            <Campo etiqueta="Avance (%)" htmlFor="a-avance" ayuda={f.status === "completada" ? "Completada: 100 %." : undefined}>
              <Input id="a-avance" type="number" min={0} max={100} className="h-9" disabled={f.status === "completada"}
                value={f.progress_pct} onChange={(e) => cambiar("progress_pct", Math.max(0, Math.min(100, Number(e.target.value) || 0)))} />
            </Campo>
          </div>
          <Campo etiqueta="Nota de verificación" htmlFor="a-verif">
            <Textarea id="a-verif" rows={2} value={f.verification_note} onChange={(e) => cambiar("verification_note", e.target.value)}
              placeholder="Quién verificó el cierre y cómo." />
          </Campo>
          <Campo etiqueta="Archivos de cierre" htmlFor="a-archivos"
            ayuda="Si el archivo muestra rostros, nombres, placas u otros datos personales, recórtalos o bórralos antes de subirlo.">
            {existentes.length > 0 && (
              <ul className="mb-2 space-y-1 text-[12px]">
                {existentes.map((ev) => (
                  <li key={ev!.id} className="flex items-center justify-between gap-2">
                    <span className={ev!.status === "retirada" ? "text-pn-sub line-through" : "text-pn-texto"}>
                      {ev!.original_filename ?? "Archivo"}{ev!.contains_personal_data ? " · con datos personales" : ""}
                    </span>
                    {ev!.status === "activa" && <BotonTexto onClick={() => void verArchivo(ev!.storage_path)}>Ver</BotonTexto>}
                  </li>
                ))}
              </ul>
            )}
            <Input id="a-archivos" type="file" multiple className="h-9 text-[12px]"
              onChange={(e) => setArchivos(Array.from(e.target.files ?? []))} />
            {archivos.length > 0 && (
              <label className="mt-2 flex items-center gap-2 text-[13px] text-pn-texto">
                <Checkbox checked={datosPersonales} onCheckedChange={(v) => setDatosPersonales(!!v)} aria-label="Contiene datos personales" />
                Contiene datos personales
              </label>
            )}
          </Campo>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" className="h-9 text-[13px]" onClick={p.onCerrar}>Cancelar</Button>
            <Button type="submit" disabled={guardando} className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90">Guardar</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
