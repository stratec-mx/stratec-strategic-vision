// Recomendaciones REC-NN del diagnóstico: línea de solución, prioridad, plazo,
// código de servicio y hallazgos que atienden. Con candado de borrador.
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
  AYUDAS, LINEAS_SOLUCION, PLAZOS, PREFIJOS, PRIORIDADES, borrar, desligar, guardarRecomendacion, ligar, siguienteCodigo,
  type Recomendacion,
} from "@/lib/mdesr";
import { BotonTexto, Campo, ConfirmarBorrado, Lista, Th } from "./comun";
import { mensajeError, type PropsSeccion } from "./logica";

export function Recomendaciones(p: PropsSeccion) {
  const { exp, editable } = p;
  const { toast } = useToast();
  const [form, setForm] = useState<{ rec?: Recomendacion } | null>(null);
  const [aBorrar, setABorrar] = useState<Recomendacion | null>(null);
  const recs = useMemo(() => [...exp.recomendaciones].sort((a, b) => a.code.localeCompare(b.code)), [exp]);

  const hallazgosDe = (r: Recomendacion) =>
    exp.recHallazgos.filter((l) => l.a === r.id).map((l) => exp.hallazgos.find((h) => h.id === l.b)?.code).filter(Boolean) as string[];
  const accionesDe = (id: string) => exp.acciones.filter((a) => a.recommendation_id === id).length;
  const accionesABorrar = aBorrar ? accionesDe(aBorrar.id) : 0;

  return (
    <Tarjeta titulo="Recomendaciones"
      descripcion="Qué se recomienda hacer y en qué plazo. El plazo de la recomendación ordena el plan de mejora en inmediatas, corto plazo y seguimiento."
      acciones={editable && (
        <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setForm({})}>
          <Plus className="mr-1 h-4 w-4" /> Nueva recomendación
        </Button>
      )}>
      {recs.length === 0 ? (
        <Vacio texto={editable
          ? "Todavía no hay recomendaciones. Agrega la primera con «Nueva recomendación»; después podrás ligarla a tratamientos y crear acciones del plan de mejora."
          : "Este diagnóstico no tiene recomendaciones."} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <Th columnas={["Código", "Recomendación", "Línea", "Prioridad", "Plazo", "Servicio", "Hallazgos", "Acciones", ""]} />
            <tbody>
              {recs.map((r) => (
                <tr key={r.id} className="border-b border-pn-borde align-top last:border-0">
                  <td className="px-3 py-2.5 font-mono text-[12px] text-pn-sub">{r.code}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-pn-texto">{r.title}</div>
                    <div className="text-[12px] text-pn-sub">{r.description}</div>
                  </td>
                  <td className="px-3 py-2.5 text-pn-texto">{LINEAS_SOLUCION.label(r.solution_line)}</td>
                  <td className="px-3 py-2.5 text-pn-texto">{PRIORIDADES.label(r.priority)}</td>
                  <td className="px-3 py-2.5 text-pn-texto">{PLAZOS.label(r.term)}</td>
                  <td className="px-3 py-2.5 font-mono text-[12px] text-pn-sub">{r.service_code ?? "—"}</td>
                  <td className="px-3 py-2.5 text-[12px] text-pn-sub">{hallazgosDe(r).join(", ") || "—"}</td>
                  <td className="tnum px-3 py-2.5 text-pn-texto">{accionesDe(r.id)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    {editable && (
                      <span className="inline-flex gap-3">
                        <BotonTexto onClick={() => setForm({ rec: r })}>Editar</BotonTexto>
                        <BotonTexto peligro onClick={() => setABorrar(r)}>Borrar</BotonTexto>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && <FormularioRecomendacion {...p} rec={form.rec} onCerrar={() => setForm(null)} />}

      <ConfirmarBorrado abierto={!!aBorrar} titulo={`¿Borrar ${aBorrar?.code ?? "la recomendación"}?`}
        descripcion="Se quita la recomendación y sus ligas con hallazgos y tratamientos."
        bloqueo={accionesABorrar ? `Tiene ${accionesABorrar} ${accionesABorrar === 1 ? "acción" : "acciones"} en el plan de mejora. Bórralas o pásalas a otra recomendación antes de borrarla.` : null}
        onCerrar={() => setABorrar(null)}
        onConfirmar={async () => {
          try {
            await borrar(p.sb, "recommendations", aBorrar!.id);
            toast({ title: "Recomendación borrada" });
            setABorrar(null);
            await p.recargar();
          } catch (e) {
            toast({ title: mensajeError(e, "No se pudo borrar la recomendación"), variant: "destructive" });
          }
        }} />
    </Tarjeta>
  );
}

function FormularioRecomendacion(p: PropsSeccion & { rec?: Recomendacion; onCerrar: () => void }) {
  const { exp, rec } = p;
  const { toast } = useToast();
  const antes = useMemo(() => (rec ? exp.recHallazgos.filter((l) => l.a === rec.id).map((l) => l.b) : []), [exp, rec]);
  const [f, setF] = useState({
    code: rec?.code ?? siguienteCodigo(PREFIJOS.recomendacion, exp.recomendaciones.map((r) => r.code)),
    title: rec?.title ?? "",
    description: rec?.description ?? "",
    solution_line: (rec?.solution_line ?? "") as Recomendacion["solution_line"] | "",
    priority: rec?.priority ?? "media",
    term: rec?.term ?? "corto",
    service_code: rec?.service_code ?? "",
  });
  const [hallazgos, setHallazgos] = useState<string[]>(antes);
  const [guardando, setGuardando] = useState(false);
  const cambiar = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.code.trim() || !f.title.trim() || !f.description.trim()) {
      toast({ title: "Escribe el código, el título y la descripción.", variant: "destructive" });
      return;
    }
    if (!f.solution_line) { toast({ title: "Elige la línea de solución.", variant: "destructive" }); return; }
    setGuardando(true);
    try {
      const id = await guardarRecomendacion(p.sb, {
        id: rec?.id, assessment_id: exp.diagnostico.id, code: f.code.trim().toUpperCase(), title: f.title, description: f.description,
        solution_line: f.solution_line, priority: f.priority, term: f.term, service_code: f.service_code.trim().toUpperCase() || null,
      });
      for (const h of hallazgos.filter((x) => !antes.includes(x))) await ligar(p.sb, "recommendation_findings", id, h);
      for (const h of antes.filter((x) => !hallazgos.includes(x))) await desligar(p.sb, "recommendation_findings", id, h);
      toast({ title: rec ? "Recomendación actualizada" : "Recomendación agregada" });
      p.onCerrar();
      await p.recargar();
    } catch (err) {
      toast({ title: mensajeError(err, "No se pudo guardar la recomendación"), variant: "destructive" });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) p.onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{rec ? `Editar ${rec.code}` : "Nueva recomendación"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">Diagnóstico {exp.diagnostico.code}</SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Código" htmlFor="r-code">
              <Input id="r-code" className="h-9 font-mono" value={f.code} onChange={(e) => cambiar("code", e.target.value)} />
            </Campo>
            <Campo etiqueta="Código de servicio (opcional)" htmlFor="r-serv" ayuda="Como STR-01 o STR-01.2.">
              <Input id="r-serv" className="h-9 font-mono" value={f.service_code} onChange={(e) => cambiar("service_code", e.target.value)} placeholder="STR-01" />
            </Campo>
          </div>
          <Campo etiqueta="Título" htmlFor="r-title">
            <Input id="r-title" className="h-9" value={f.title} onChange={(e) => cambiar("title", e.target.value)} />
          </Campo>
          <Campo etiqueta="Descripción" htmlFor="r-desc">
            <Textarea id="r-desc" rows={3} value={f.description} onChange={(e) => cambiar("description", e.target.value)} />
          </Campo>
          <Campo etiqueta="Línea de solución" ayuda={AYUDAS.linea_solucion}>
            <Lista etiqueta="Línea de solución" valor={f.solution_line} opciones={LINEAS_SOLUCION}
              onCambio={(v) => cambiar("solution_line", v as Recomendacion["solution_line"] | "")} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Prioridad" ayuda={AYUDAS.recomendacion.prioridad}>
              <Lista etiqueta="Prioridad" valor={f.priority} opciones={PRIORIDADES} onCambio={(v) => v && cambiar("priority", v as Recomendacion["priority"])} />
            </Campo>
            <Campo etiqueta="Plazo" ayuda={AYUDAS.recomendacion.plazo}>
              <Lista etiqueta="Plazo" valor={f.term} opciones={PLAZOS} onCambio={(v) => v && cambiar("term", v as Recomendacion["term"])} />
            </Campo>
          </div>
          <Campo etiqueta="Hallazgos que atiende"
            ayuda={exp.hallazgos.length ? undefined : "Este diagnóstico aún no tiene hallazgos; se registran en Inspecciones."}>
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-md border border-pn-borde p-2">
              {exp.hallazgos.map((h) => (
                <label key={h.id} className="flex items-start gap-2 text-[13px] text-pn-texto">
                  <Checkbox checked={hallazgos.includes(h.id)} aria-label={`${h.code} ${h.title}`}
                    onCheckedChange={(v) => setHallazgos((xs) => (v ? [...xs, h.id] : xs.filter((x) => x !== h.id)))} />
                  <span><span className="font-mono text-[12px] text-pn-sub">{h.code}</span> {h.title}</span>
                </label>
              ))}
              {!exp.hallazgos.length && <span className="text-[12px] text-pn-sub">Sin hallazgos.</span>}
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
