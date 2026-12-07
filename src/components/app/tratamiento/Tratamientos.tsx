// Tratamientos por escenario: estrategia, descripción, justificación, nivel
// meta y quién lo atiende, con sus recomendaciones ligadas. Con candado de
// borrador (mdesr_guard_content).
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { NivelBadge, Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  AYUDAS, ESTRATEGIAS, NIVELES, RESPONSABLES, borrar, desligar, guardarTratamiento, ligar, matrizRiesgos,
  type Escenario, type NivelRiesgo, type Tratamiento,
} from "@/lib/mdesr";
import { rutaPaso } from "@/lib/proyectoPasos";
import { BotonTexto, Campo, ConfirmarBorrado, Lista } from "./comun";
import { mensajeError, type PropsSeccion } from "./logica";

const MINIMO_ACEPTAR = 10;

export function Tratamientos(p: PropsSeccion) {
  const { exp, editable, bandas } = p;
  const { toast } = useToast();
  const filas = useMemo(() => matrizRiesgos(exp), [exp]);
  const [form, setForm] = useState<{ escenario: Escenario; tratamiento?: Tratamiento } | null>(null);
  const [aBorrar, setABorrar] = useState<Tratamiento | null>(null);

  const recsDe = (t: Tratamiento) =>
    exp.tratRecs.filter((l) => l.a === t.id).map((l) => exp.recomendaciones.find((r) => r.id === l.b)).filter(Boolean);

  return (
    <Tarjeta titulo="Tratamientos por escenario"
      descripcion="Para cada escenario valorado, define cómo se va a tratar el riesgo y qué recomendaciones lo atienden. Aceptar el riesgo requiere justificación.">
      {filas.length === 0 ? (
        <Vacio texto="Este diagnóstico aún no tiene escenarios de riesgo. Regístralos en el paso 3 (pestaña Amenazas y escenarios) y valóralos en el paso 4 (Riesgos); después vuelve aquí para definir su tratamiento." />
      ) : (
        <div className="space-y-3">
          {filas.map((f) => {
            const trats = exp.tratamientos.filter((t) => t.risk_scenario_id === f.escenario.id);
            return (
              <div key={f.escenario.id} className="rounded-lg border border-pn-borde">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-pn-borde bg-pn-calido/60 px-3 py-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] text-pn-sub">{f.escenario.code}</span>
                    <span className="text-[13px] font-medium text-pn-texto">{f.escenario.title}</span>
                    <NivelBadge nivel={f.nivel} bandas={bandas} />
                    {f.amenaza && <span className="text-[12px] text-pn-sub">Amenaza: {f.amenaza.name}</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    {!f.nivel && (
                      <Link to={rutaPaso(exp.diagnostico.project_id, "riesgos", exp.diagnostico.id)} className="text-[12px] font-semibold text-pn-navy hover:underline">Valorar en el paso 4 (Riesgos)</Link>
                    )}
                    {editable && (
                      <BotonTexto onClick={() => setForm({ escenario: f.escenario })}>
                        <span className="inline-flex items-center gap-1"><Plus className="h-3 w-3" /> Agregar tratamiento</span>
                      </BotonTexto>
                    )}
                  </div>
                </div>
                {trats.length === 0 ? (
                  <p className="px-3 py-2.5 text-[13px] text-pn-sub">Sin tratamiento definido.</p>
                ) : (
                  <ul className="divide-y divide-pn-borde">
                    {trats.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-start justify-between gap-3 px-3 py-2.5 text-[13px]">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-pn-texto">{ESTRATEGIAS.label(t.strategy)}</span>
                            <span className="text-[12px] text-pn-sub">A cargo de: {RESPONSABLES.label(t.owner_party)}</span>
                            {t.target_level && <span className="flex items-center gap-1 text-[12px] text-pn-sub">Meta <NivelBadge nivel={t.target_level} /></span>}
                          </div>
                          <p className="text-pn-texto">{t.description}</p>
                          {t.justification && <p className="text-[12px] text-pn-sub">Justificación: {t.justification}</p>}
                          <p className="text-[12px] text-pn-sub">
                            Recomendaciones: {recsDe(t).length ? recsDe(t).map((r) => `${r!.code} ${r!.title}`).join(" · ") : "ninguna ligada"}
                          </p>
                        </div>
                        {editable && (
                          <div className="flex gap-3">
                            <BotonTexto onClick={() => setForm({ escenario: f.escenario, tratamiento: t })}>Editar</BotonTexto>
                            <BotonTexto peligro onClick={() => setABorrar(t)}>Borrar</BotonTexto>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {form && <FormularioTratamiento {...p} escenario={form.escenario} tratamiento={form.tratamiento} onCerrar={() => setForm(null)} />}

      <ConfirmarBorrado abierto={!!aBorrar} titulo="¿Borrar el tratamiento?"
        descripcion="Se quita el tratamiento y sus ligas con recomendaciones. Las recomendaciones y acciones no se borran."
        onCerrar={() => setABorrar(null)}
        onConfirmar={async () => {
          try {
            await borrar(p.sb, "treatments", aBorrar!.id);
            toast({ title: "Tratamiento borrado" });
            setABorrar(null);
            await p.recargar();
          } catch (e) {
            toast({ title: mensajeError(e, "No se pudo borrar el tratamiento"), variant: "destructive" });
          }
        }} />
    </Tarjeta>
  );
}

function FormularioTratamiento(p: PropsSeccion & { escenario: Escenario; tratamiento?: Tratamiento; onCerrar: () => void }) {
  const { exp, escenario, tratamiento: t } = p;
  const { toast } = useToast();
  const ligadasAntes = useMemo(() => (t ? exp.tratRecs.filter((l) => l.a === t.id).map((l) => l.b) : []), [exp, t]);
  const [strategy, setStrategy] = useState<Tratamiento["strategy"] | "">(t?.strategy ?? "");
  const [description, setDescription] = useState(t?.description ?? "");
  const [justification, setJustification] = useState(t?.justification ?? "");
  const [target, setTarget] = useState<NivelRiesgo | "">(t?.target_level ?? "");
  const [owner, setOwner] = useState<Tratamiento["owner_party"]>(t?.owner_party ?? "cliente");
  const [recs, setRecs] = useState<string[]>(ligadasAntes);
  const [guardando, setGuardando] = useState(false);
  const largo = justification.trim().length;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!strategy) { toast({ title: "Elige la estrategia.", variant: "destructive" }); return; }
    if (!description.trim()) { toast({ title: "Describe el tratamiento.", variant: "destructive" }); return; }
    if (strategy === "aceptar" && largo < MINIMO_ACEPTAR) {
      toast({ title: `Para aceptar el riesgo, la justificación debe tener al menos ${MINIMO_ACEPTAR} letras.`, variant: "destructive" });
      return;
    }
    setGuardando(true);
    try {
      const id = await guardarTratamiento(p.sb, {
        id: t?.id, risk_scenario_id: escenario.id, strategy, description, justification: justification || null,
        target_level: target || null, owner_party: owner,
      });
      for (const r of recs.filter((x) => !ligadasAntes.includes(x))) await ligar(p.sb, "treatment_recommendations", id, r);
      for (const r of ligadasAntes.filter((x) => !recs.includes(x))) await desligar(p.sb, "treatment_recommendations", id, r);
      toast({ title: t ? "Tratamiento actualizado" : "Tratamiento agregado" });
      p.onCerrar();
      await p.recargar();
    } catch (err) {
      toast({ title: mensajeError(err, "No se pudo guardar el tratamiento"), variant: "destructive" });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) p.onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{t ? "Editar tratamiento" : "Nuevo tratamiento"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">{escenario.code} · {escenario.title}</SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <Campo etiqueta="Estrategia" ayuda={AYUDAS.tratamiento.estrategia}>
            <Lista etiqueta="Estrategia" valor={strategy} opciones={ESTRATEGIAS} onCambio={(v) => setStrategy(v as Tratamiento["strategy"] | "")} />
          </Campo>
          <Campo etiqueta="Descripción" htmlFor="t-desc">
            <Textarea id="t-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Qué se hará con este riesgo." />
          </Campo>
          <Campo etiqueta={strategy === "aceptar" ? "Justificación (obligatoria)" : "Justificación"} htmlFor="t-just"
            ayuda={strategy === "aceptar" ? `${largo} de ${MINIMO_ACEPTAR} letras como mínimo. Explica por qué se acepta el riesgo.` : undefined}>
            <Textarea id="t-just" rows={2} value={justification} onChange={(e) => setJustification(e.target.value)} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Nivel meta" ayuda={AYUDAS.tratamiento.nivel_meta}>
              <Lista etiqueta="Nivel meta" valor={target} opciones={NIVELES} vacio="Sin nivel meta" onCambio={(v) => setTarget(v as NivelRiesgo | "")} />
            </Campo>
            <Campo etiqueta="A cargo de" ayuda={AYUDAS.tratamiento.a_cargo}>
              <Lista etiqueta="A cargo de" valor={owner} opciones={RESPONSABLES} onCambio={(v) => v && setOwner(v as Tratamiento["owner_party"])} />
            </Campo>
          </div>
          <Campo etiqueta="Recomendaciones que lo atienden"
            ayuda={exp.recomendaciones.length ? undefined : "Todavía no hay recomendaciones. Agrégalas en la pestaña Recomendaciones y después lígalas aquí."}>
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-md border border-pn-borde p-2">
              {exp.recomendaciones.map((r) => (
                <label key={r.id} className="flex items-start gap-2 text-[13px] text-pn-texto">
                  <Checkbox checked={recs.includes(r.id)} aria-label={`${r.code} ${r.title}`}
                    onCheckedChange={(v) => setRecs((xs) => (v ? [...xs, r.id] : xs.filter((x) => x !== r.id)))} />
                  <span><span className="font-mono text-[12px] text-pn-sub">{r.code}</span> {r.title}</span>
                </label>
              ))}
              {!exp.recomendaciones.length && <span className="text-[12px] text-pn-sub">Sin recomendaciones.</span>}
            </div>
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
