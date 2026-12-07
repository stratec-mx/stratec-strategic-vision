// Revisiones de seguimiento del plan: tipo, fecha, resumen, conclusiones y
// próxima revisión. Se registran también después de aprobar el diagnóstico.
import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import { AYUDAS, TIPOS_SEGUIMIENTO, fechaCorta, hoyMx, registrarSeguimiento, type Seguimiento } from "@/lib/mdesr";
import { Campo, Lista } from "./comun";
import { mensajeError, type PropsSeccion } from "./logica";

export function Seguimientos(p: PropsSeccion) {
  const { exp, seguimiento, nombres } = p;
  const [alta, setAlta] = useState(false);
  const lista = [...exp.seguimientos].sort((a, b) => b.review_date.localeCompare(a.review_date));

  return (
    <Tarjeta titulo="Revisiones de seguimiento"
      descripcion="Cada revisión deja constancia de cómo va el plan, qué se concluyó y cuándo es la siguiente."
      acciones={seguimiento && (
        <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setAlta(true)}>
          <Plus className="mr-1 h-4 w-4" /> Registrar revisión
        </Button>
      )}>
      {lista.length === 0 ? (
        <Vacio texto={seguimiento ? "Todavía no hay revisiones. Registra la primera cuando revises el avance del plan con el cliente." : "No hay revisiones de seguimiento."} />
      ) : (
        <ul className="divide-y divide-pn-borde">
          {lista.map((s) => (
            <li key={s.id} className="py-2.5 text-[13px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="font-medium text-pn-texto">{fechaCorta(s.review_date)} · {TIPOS_SEGUIMIENTO.label(s.review_type)}</span>
                <span className="text-[12px] text-pn-sub">{nombres[s.reviewed_by] ?? "Equipo del proyecto"}</span>
                {!s.assessment_id && <span className="text-[12px] text-pn-sub">Del proyecto</span>}
                {s.next_review_date && <span className="text-[12px] text-pn-sub">Próxima: {fechaCorta(s.next_review_date)}</span>}
              </div>
              <p className="mt-0.5 whitespace-pre-line text-pn-texto">{s.summary}</p>
              {s.conclusions && <p className="mt-0.5 whitespace-pre-line text-[12px] text-pn-sub">Conclusiones: {s.conclusions}</p>}
            </li>
          ))}
        </ul>
      )}
      {alta && <FormularioSeguimiento {...p} onCerrar={() => setAlta(false)} />}
    </Tarjeta>
  );
}

function FormularioSeguimiento(p: PropsSeccion & { onCerrar: () => void }) {
  const { exp } = p;
  const { toast } = useToast();
  const [f, setF] = useState({
    review_type: "seguimiento" as Seguimiento["review_type"], review_date: hoyMx(), summary: "", conclusions: "", next_review_date: "",
  });
  const [guardando, setGuardando] = useState(false);
  const cambiar = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.review_date) { toast({ title: "Indica la fecha de la revisión.", variant: "destructive" }); return; }
    if (f.next_review_date && f.next_review_date < f.review_date) {
      toast({ title: "La próxima revisión no puede ser antes de esta.", variant: "destructive" });
      return;
    }
    setGuardando(true);
    try {
      await registrarSeguimiento(p.sb, {
        project_id: exp.diagnostico.project_id, assessment_id: exp.diagnostico.id, review_type: f.review_type,
        review_date: f.review_date, summary: f.summary, conclusions: f.conclusions || null, next_review_date: f.next_review_date || null,
      });
      toast({ title: "Revisión registrada" });
      p.onCerrar();
      await p.recargar();
    } catch (err) {
      toast({ title: mensajeError(err, "No se pudo registrar la revisión"), variant: "destructive" });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) p.onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">Registrar revisión de seguimiento</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">Diagnóstico {exp.diagnostico.code}</SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Tipo" ayuda={AYUDAS.seguimiento.tipo}>
              <Lista etiqueta="Tipo de revisión" valor={f.review_type} opciones={TIPOS_SEGUIMIENTO}
                onCambio={(v) => v && cambiar("review_type", v as Seguimiento["review_type"])} />
            </Campo>
            <Campo etiqueta="Fecha" htmlFor="s-fecha">
              <Input id="s-fecha" type="date" className="h-9" value={f.review_date} onChange={(e) => cambiar("review_date", e.target.value)} />
            </Campo>
          </div>
          <Campo etiqueta="Resumen" htmlFor="s-resumen">
            <Textarea id="s-resumen" rows={3} value={f.summary} onChange={(e) => cambiar("summary", e.target.value)}
              placeholder="Qué se revisó y cómo va el plan." />
          </Campo>
          <Campo etiqueta="Conclusiones" htmlFor="s-concl">
            <Textarea id="s-concl" rows={2} value={f.conclusions} onChange={(e) => cambiar("conclusions", e.target.value)} />
          </Campo>
          <Campo etiqueta="Próxima revisión" htmlFor="s-prox">
            <Input id="s-prox" type="date" className="h-9" value={f.next_review_date} onChange={(e) => cambiar("next_review_date", e.target.value)} />
          </Campo>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" className="h-9 text-[13px]" onClick={p.onCerrar}>Cancelar</Button>
            <Button type="submit" disabled={guardando} className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90">Registrar</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
