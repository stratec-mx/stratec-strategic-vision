// Controles del diagnóstico (C-NN): alta, edición, borrado y revisiones de
// eficacia. Las revisiones solo se agregan; la más reciente es la que cuenta.
import { useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  AYUDAS, CALIFICACIONES_EFICACIA, ESTADOS_CONTROL, LINEAS_SOLUCION, METODOS_EFICACIA, NATURALEZAS_CONTROL, PREFIJOS,
  borrar, errorMdesr, fechaCorta, guardarControl, registrarEficacia, siguienteCodigo,
  type Control, type Expediente, type RevisionEficacia,
} from "@/lib/mdesr";
import { BotonSecundario, Vacio } from "@/components/app/mdesr/ui";
import { BotonPrimario, Campo, Lista } from "./Campos";
import { respalda, ultimaEficacia } from "./util";

type FormControl = Pick<Control, "code" | "name" | "control_nature" | "control_line" | "status"> & {
  id?: string; description: string; area_id: string | null;
};

const vacioControl = (codigo: string): FormControl => ({
  code: codigo, name: "", description: "", control_nature: "preventivo", control_line: "fisico", status: "existente", area_id: null,
});

export const EficaciaBadge = ({ r }: { r: RevisionEficacia | null }) =>
  r ? (
    <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${respalda(r)
      ? "border-emerald-300 text-emerald-800" : "border-red-300 text-red-800"}`}>
      {CALIFICACIONES_EFICACIA.label(r.rating)}
    </span>
  ) : <span className="text-[12px] text-pn-sub">Sin revisar</span>;

export function ControlesPanel(p: {
  sb: SupabaseClient; exp: Expediente; puede: boolean; nombres: Record<string, string>; onCambio: () => Promise<void> | void;
}) {
  const { sb, exp, puede, nombres, onCambio } = p;
  const { toast } = useToast();
  const [form, setForm] = useState<FormControl | null>(null);
  const [eficacia, setEficacia] = useState<Control | null>(null);
  const [aBorrar, setABorrar] = useState<Control | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const areas = useMemo(() => {
    const deSede = exp.sede ? exp.areas.filter((a) => a.site_id === exp.sede!.id) : exp.areas;
    return deSede.map((a) => ({ id: a.id, label: a.name }));
  }, [exp.areas, exp.sede]);
  const areaDe = (id: string | null) => exp.areas.find((a) => a.id === id)?.name ?? "—";

  const guardar = async () => {
    if (!form) return;
    if (!form.code.trim() || !form.name.trim()) { toast({ title: "Escribe el código y el nombre del control.", variant: "destructive" }); return; }
    setOcupado(true);
    try {
      await guardarControl(sb, {
        id: form.id, assessment_id: exp.diagnostico.id, code: form.code.trim().toUpperCase(), name: form.name,
        description: form.description, control_nature: form.control_nature, control_line: form.control_line,
        status: form.status, area_id: form.area_id,
      });
      toast({ title: form.id ? `Control ${form.code} actualizado` : `Control ${form.code} agregado` });
      setForm(null);
      await onCambio();
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo guardar el control"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  const confirmarBorrado = async () => {
    if (!aBorrar) return;
    setOcupado(true);
    try {
      await borrar(sb, "controls", aBorrar.id);
      toast({ title: `Control ${aBorrar.code} borrado` });
      setABorrar(null);
      await onCambio();
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo borrar el control"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  const conHistorial = (c: Control) =>
    exp.eficacias.some((x) => x.control_id === c.id) || exp.evalControles.some((x) => x.control_id === c.id);

  return (
    <>
      {puede && (
        <div className="mb-3 flex justify-end">
          <BotonSecundario onClick={() => setForm(vacioControl(siguienteCodigo(PREFIJOS.control, exp.controles.map((c) => c.code))))}>
            <Plus className="h-3.5 w-3.5" /> Agregar control
          </BotonSecundario>
        </div>
      )}
      {exp.controles.length === 0 ? (
        <Vacio texto={puede
          ? "Aún no hay controles. Registra los que observaste funcionando (cerraduras, cámaras, procedimientos) y los que se proponen."
          : "Este diagnóstico no tiene controles registrados."} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-pn-sub">
                {["Código", "Control", "Naturaleza", "Línea", "Estado", "Área", "Eficacia", ""].map((t, i) => (
                  <th key={i} className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {exp.controles.map((c) => (
                <tr key={c.id} className="border-b border-pn-borde last:border-0">
                  <td className="px-3 py-2.5 font-mono text-[12px]">{c.code}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-pn-texto">{c.name}</div>
                    {c.description && <div className="text-[12px] text-pn-sub">{c.description}</div>}
                  </td>
                  <td className="px-3 py-2.5">{NATURALEZAS_CONTROL.label(c.control_nature)}</td>
                  <td className="px-3 py-2.5">{LINEAS_SOLUCION.label(c.control_line)}</td>
                  <td className="px-3 py-2.5">{ESTADOS_CONTROL.label(c.status)}</td>
                  <td className="px-3 py-2.5">{areaDe(c.area_id)}</td>
                  <td className="px-3 py-2.5"><EficaciaBadge r={ultimaEficacia(exp.eficacias, c.id)} /></td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <button type="button" className="mr-2 inline-flex items-center gap-1 text-[12px] font-semibold text-pn-navy hover:underline"
                      onClick={() => setEficacia(c)}>
                      <ShieldCheck className="h-3.5 w-3.5" /> {puede ? "Registrar eficacia" : "Ver eficacia"}
                    </button>
                    {puede && (
                      <>
                        <button type="button" aria-label={`Editar ${c.code}`} className="mr-1 rounded p-1 text-pn-sub hover:bg-pn-calido"
                          onClick={() => setForm({ id: c.id, code: c.code, name: c.name, description: c.description ?? "", control_nature: c.control_nature, control_line: c.control_line, status: c.status, area_id: c.area_id })}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" aria-label={`Borrar ${c.code}`} className="rounded p-1 text-pn-sub hover:bg-pn-calido"
                          onClick={() => setABorrar(c)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Sheet open={!!form} onOpenChange={(v) => { if (!v) setForm(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle className="text-[17px] text-pn-texto">{form?.id ? `Editar ${form.code}` : "Nuevo control"}</SheetTitle>
            <SheetDescription className="text-[13px] text-pn-sub">
              Registra lo que se observó. Un control propuesto todavía no existe: no reduce el riesgo residual.
            </SheetDescription>
          </SheetHeader>
          {form && (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <Campo id="c-code" etiqueta="Código">
                  <Input id="c-code" className="h-9 font-mono" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
                </Campo>
                <div className="col-span-2">
                  <Campo id="c-name" etiqueta="Nombre del control">
                    <Input id="c-name" className="h-9" value={form.name} maxLength={200} onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Ej. Control de acceso de visitantes en recepción" />
                  </Campo>
                </div>
              </div>
              <Campo id="c-desc" etiqueta="Descripción (lo observado)" ayuda={AYUDAS.control.descripcion}>
                <Textarea id="c-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </Campo>
              <div className="grid grid-cols-2 gap-3">
                <Lista etiqueta="Naturaleza" valor={form.control_nature} opciones={NATURALEZAS_CONTROL} ayuda={AYUDAS.control.naturaleza}
                  onCambio={(v) => v && setForm({ ...form, control_nature: v })} />
                <Lista etiqueta="Línea" valor={form.control_line} opciones={LINEAS_SOLUCION} ayuda={AYUDAS.linea_solucion}
                  onCambio={(v) => v && setForm({ ...form, control_line: v })} />
                <Lista etiqueta="Estado del control" valor={form.status} opciones={ESTADOS_CONTROL} ayuda={AYUDAS.control.estado}
                  onCambio={(v) => v && setForm({ ...form, status: v })} />
                <Lista etiqueta="Área" valor={form.area_id} opciones={areas} vacio="Sin área específica"
                  onCambio={(v) => setForm({ ...form, area_id: v })}
                  ayuda={areas.length ? undefined : "Las áreas se registran en Inspecciones, al capturar hallazgos."} />
              </div>
              <BotonPrimario className="w-full" disabled={ocupado} onClick={() => void guardar()}>
                {ocupado ? "Guardando…" : "Guardar control"}
              </BotonPrimario>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {eficacia && (
        <EficaciaSheet sb={sb} exp={exp} control={eficacia} puede={puede} nombres={nombres}
          onCerrar={() => setEficacia(null)} onCambio={onCambio} />
      )}

      <AlertDialog open={!!aBorrar} onOpenChange={(v) => { if (!v) setABorrar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar el control {aBorrar?.code}?</AlertDialogTitle>
            <AlertDialogDescription>
              {aBorrar && conHistorial(aBorrar)
                ? "Este control ya tiene revisiones de eficacia o se usó en una evaluación: la base no permitirá borrarlo, para conservar el historial. Si ya no aplica, cámbialo a «Propuesto» o corrige su descripción."
                : "Se quitará del diagnóstico y de los escenarios a los que estaba ligado."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={ocupado || (!!aBorrar && conHistorial(aBorrar))} onClick={(e) => { e.preventDefault(); void confirmarBorrado(); }}>
              Borrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function EficaciaSheet(p: {
  sb: SupabaseClient; exp: Expediente; control: Control; puede: boolean; nombres: Record<string, string>;
  onCerrar: () => void; onCambio: () => Promise<void> | void;
}) {
  const { sb, exp, control, puede, nombres, onCerrar, onCambio } = p;
  const { toast } = useToast();
  const [rating, setRating] = useState<RevisionEficacia["rating"] | null>(null);
  const [method, setMethod] = useState<RevisionEficacia["method"] | null>("observacion");
  const [justificacion, setJustificacion] = useState("");
  const [evidencia, setEvidencia] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const historial = exp.eficacias.filter((e) => e.control_id === control.id).sort((a, b) => b.evaluated_at.localeCompare(a.evaluated_at));
  const evidencias = exp.evidencias.filter((e) => e.status === "activa" && e.assessment_id === exp.diagnostico.id)
    .map((e) => ({ id: e.id, label: e.description || e.original_filename || "Evidencia sin descripción" }));
  const largo = justificacion.trim().length;

  const guardar = async () => {
    if (!rating || !method) { toast({ title: "Elige la calificación y el método.", variant: "destructive" }); return; }
    if (largo < 10) { toast({ title: "La justificación debe tener al menos 10 letras.", variant: "destructive" }); return; }
    setOcupado(true);
    try {
      await registrarEficacia(sb, { control_id: control.id, rating, method, justification: justificacion, evidence_id: evidencia });
      toast({ title: `Eficacia de ${control.code} registrada` });
      setRating(null);
      setJustificacion("");
      setEvidencia(null);
      await onCambio();
    } catch (e) {
      toast({ title: errorMdesr(e as { message?: string }, "No se pudo registrar la eficacia"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">Eficacia de {control.code}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">
            {control.name}. Solo una eficacia parcial, adecuada o efectiva respalda que el riesgo residual quede por debajo del inherente.
          </SheetDescription>
        </SheetHeader>
        {puede && (
          <div className="mt-4 space-y-3 rounded-lg border border-pn-borde p-3">
            <div className="grid grid-cols-2 gap-3">
              <Lista etiqueta="Calificación" valor={rating} opciones={CALIFICACIONES_EFICACIA} onCambio={setRating} ayuda={AYUDAS.control.calificacion} />
              <Lista etiqueta="Método" valor={method} opciones={METODOS_EFICACIA} onCambio={setMethod} ayuda={AYUDAS.control.metodo} />
            </div>
            <Campo id="ef-just" etiqueta="Justificación" ayuda={`${largo} de 10 letras como mínimo`}>
              <Textarea id="ef-just" rows={3} value={justificacion} onChange={(e) => setJustificacion(e.target.value)}
                placeholder="Qué se observó o probó y con qué resultado." />
            </Campo>
            <Lista etiqueta="Evidencia (opcional)" valor={evidencia} opciones={evidencias} vacio="Sin evidencia"
              onCambio={setEvidencia} deshabilitado={!evidencias.length}
              ayuda={evidencias.length ? undefined : "Las evidencias se suben en Inspecciones, pestaña Evidencias."} />
            <BotonPrimario className="w-full" disabled={ocupado} onClick={() => void guardar()}>
              {ocupado ? "Guardando…" : "Registrar eficacia"}
            </BotonPrimario>
          </div>
        )}
        <div className="mt-4">
          <div className="mb-2 text-[13px] font-semibold text-pn-texto">Historial</div>
          {historial.length === 0 ? <p className="text-[12px] text-pn-sub">Sin revisiones de eficacia.</p> : (
            <ul className="space-y-2">
              {historial.map((h, i) => (
                <li key={h.id} className="rounded-md border border-pn-borde px-3 py-2 text-[12px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <EficaciaBadge r={h} />
                    <span className="text-pn-sub">{METODOS_EFICACIA.label(h.method)} · {fechaCorta(h.evaluated_at)} · {nombres[h.evaluated_by] ?? "Equipo"}</span>
                    {i === 0 && <span className="text-[11px] font-semibold text-pn-navy">Vigente</span>}
                  </div>
                  <p className="mt-1 text-pn-texto">{h.justification}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
