// Indicadores del proyecto y sus mediciones. Sin candado de estado: se miden
// también después de aprobar. Las mediciones solo se agregan (no se editan).
import { Fragment, useMemo, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  AYUDAS, DIRECCIONES_INDICADOR, FRECUENCIAS, PREFIJOS, borrar, fechaCorta, guardarIndicador, hoyMx, registrarMedicion, siguienteCodigo,
  type Indicador,
} from "@/lib/mdesr";
import { BotonTexto, Campo, ConfirmarBorrado, Lista, Th } from "./comun";
import { mensajeError, type PropsSeccion } from "./logica";

const numero = (s: string): number | null | "error" => {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : "error";
};

export function Indicadores(p: PropsSeccion) {
  const { exp, seguimiento } = p;
  const { toast } = useToast();
  const [form, setForm] = useState<{ ind?: Indicador } | null>(null);
  const [medir, setMedir] = useState<Indicador | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [aBorrar, setABorrar] = useState<Indicador | null>(null);
  const inds = useMemo(() => [...exp.indicadores].sort((a, b) => a.code.localeCompare(b.code)), [exp]);
  const medicionesDe = (id: string) =>
    exp.mediciones.filter((m) => m.indicator_id === id).sort((a, b) => b.period_start.localeCompare(a.period_start));
  const recDe = (id: string | null) => {
    if (!id) return "—";
    const r = exp.recomendaciones.find((x) => x.id === id);
    return r ? r.code : "Otro diagnóstico";
  };

  return (
    <Tarjeta titulo="Indicadores y mediciones"
      descripcion="Indicadores del proyecto para comprobar que las acciones funcionan. Cada medición registra el periodo, el valor y de dónde sale el dato."
      acciones={seguimiento && (
        <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setForm({})}>
          <Plus className="mr-1 h-4 w-4" /> Nuevo indicador
        </Button>
      )}>
      {inds.length === 0 ? (
        <Vacio texto={seguimiento ? "Todavía no hay indicadores. Crea uno aquí o desde una acción del plan de mejora." : "Este proyecto no tiene indicadores."} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <Th columnas={["Código", "Indicador", "Meta", "Frecuencia", "Recomendación", "Última medición", ""]} />
            <tbody>
              {inds.map((i) => {
                const ms = medicionesDe(i.id);
                const ultima = ms[0];
                return (
                  <Fragment key={i.id}>
                    <tr className="border-b border-pn-borde align-top">
                      <td className="px-3 py-2.5 font-mono text-[12px] text-pn-sub">{i.code}</td>
                      <td className="px-3 py-2.5">
                        <div className={`font-medium ${i.active ? "text-pn-texto" : "text-pn-sub line-through"}`}>{i.name}</div>
                        <div className="text-[11px] text-pn-sub">{DIRECCIONES_INDICADOR.label(i.direction)}{i.formula ? ` · ${i.formula}` : ""}</div>
                      </td>
                      <td className="tnum px-3 py-2.5 text-pn-texto">{i.target_value != null ? `${i.target_value}${i.unit ? ` ${i.unit}` : ""}` : "—"}</td>
                      <td className="px-3 py-2.5 text-pn-texto">{FRECUENCIAS.label(i.frequency)}</td>
                      <td className="px-3 py-2.5 font-mono text-[12px] text-pn-sub">{recDe(i.recommendation_id)}</td>
                      <td className="px-3 py-2.5 text-pn-texto">
                        {ultima ? <>{ultima.value}{i.unit ? ` ${i.unit}` : ""} <span className="text-[11px] text-pn-sub">({fechaCorta(ultima.period_end)})</span></> : "Sin mediciones"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <span className="inline-flex gap-3">
                          {ms.length > 0 && <BotonTexto onClick={() => setAbierto(abierto === i.id ? null : i.id)}>{abierto === i.id ? "Ocultar" : `Historial (${ms.length})`}</BotonTexto>}
                          {seguimiento && i.active && <BotonTexto onClick={() => setMedir(i)}>Registrar medición</BotonTexto>}
                          {seguimiento && <BotonTexto onClick={() => setForm({ ind: i })}>Editar</BotonTexto>}
                          {seguimiento && <BotonTexto peligro onClick={() => setABorrar(i)}>Borrar</BotonTexto>}
                        </span>
                      </td>
                    </tr>
                    {abierto === i.id && (
                      <tr className="border-b border-pn-borde bg-pn-calido/40">
                        <td colSpan={7} className="px-3 py-2">
                          <ul className="space-y-1 text-[12px] text-pn-texto">
                            {ms.map((m) => (
                              <li key={m.id}>
                                {fechaCorta(m.period_start)} – {fechaCorta(m.period_end)}: <strong>{m.value}{i.unit ? ` ${i.unit}` : ""}</strong>
                                {m.data_source ? <span className="text-pn-sub"> · Fuente: {m.data_source}</span> : null}
                                {m.notes ? <span className="text-pn-sub"> · {m.notes}</span> : null}
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {form && <FormularioIndicador {...p} ind={form.ind} onCerrar={() => setForm(null)} />}
      {medir && <FormularioMedicion {...p} ind={medir} onCerrar={() => setMedir(null)} />}

      <ConfirmarBorrado abierto={!!aBorrar} titulo={`¿Borrar ${aBorrar?.code ?? "el indicador"}?`}
        descripcion="Se borra el indicador con todas sus mediciones. Si solo dejó de usarse, mejor edítalo y desactívalo."
        onCerrar={() => setABorrar(null)}
        onConfirmar={async () => {
          try {
            await borrar(p.sb, "indicators", aBorrar!.id);
            toast({ title: "Indicador borrado" });
            setABorrar(null);
            await p.recargar();
          } catch (e) {
            toast({ title: mensajeError(e, "No se pudo borrar el indicador"), variant: "destructive" });
          }
        }} />
    </Tarjeta>
  );
}

function FormularioIndicador(p: PropsSeccion & { ind?: Indicador; onCerrar: () => void }) {
  const { exp, ind } = p;
  const { toast } = useToast();
  const [f, setF] = useState({
    code: ind?.code ?? siguienteCodigo(PREFIJOS.indicador, exp.indicadores.map((i) => i.code)),
    name: ind?.name ?? "", description: ind?.description ?? "", formula: ind?.formula ?? "", unit: ind?.unit ?? "",
    target: ind?.target_value != null ? String(ind.target_value) : "",
    direction: ind?.direction ?? "mayor_mejor", frequency: ind?.frequency ?? "mensual",
    recommendation_id: ind?.recommendation_id ?? "", risk_scenario_id: ind?.risk_scenario_id ?? "", active: ind?.active ?? true,
  });
  const [guardando, setGuardando] = useState(false);
  const cambiar = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  // Se conserva la liga aunque la recomendación sea de otro diagnóstico del proyecto.
  const recsOpciones = exp.recomendaciones.map((r) => ({ id: r.id, label: `${r.code} · ${r.title}` }));
  if (f.recommendation_id && !recsOpciones.some((r) => r.id === f.recommendation_id)) recsOpciones.unshift({ id: f.recommendation_id, label: "Recomendación de otro diagnóstico" });
  const escOpciones = exp.escenarios.map((s) => ({ id: s.id, label: `${s.code} · ${s.title}` }));
  if (f.risk_scenario_id && !escOpciones.some((s) => s.id === f.risk_scenario_id)) escOpciones.unshift({ id: f.risk_scenario_id, label: "Escenario de otro diagnóstico" });

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.code.trim() || !f.name.trim()) { toast({ title: "Escribe el código y el nombre.", variant: "destructive" }); return; }
    const meta = numero(f.target);
    if (meta === "error") { toast({ title: "La meta debe ser un número.", variant: "destructive" }); return; }
    setGuardando(true);
    try {
      await guardarIndicador(p.sb, {
        id: ind?.id, project_id: exp.diagnostico.project_id, code: f.code.trim().toUpperCase(), name: f.name,
        description: f.description || null, formula: f.formula || null, unit: f.unit || null, target_value: meta,
        direction: f.direction as Indicador["direction"], frequency: f.frequency as Indicador["frequency"],
        recommendation_id: f.recommendation_id || null, risk_scenario_id: f.risk_scenario_id || null, active: f.active,
      });
      toast({ title: ind ? "Indicador actualizado" : "Indicador creado" });
      p.onCerrar();
      await p.recargar();
    } catch (err) {
      toast({ title: mensajeError(err, "No se pudo guardar el indicador"), variant: "destructive" });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) p.onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{ind ? `Editar ${ind.code}` : "Nuevo indicador"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">Los indicadores son del proyecto; el código no se repite dentro del proyecto.</SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Campo etiqueta="Código" htmlFor="ind-code">
              <Input id="ind-code" className="h-9 font-mono" value={f.code} onChange={(e) => cambiar("code", e.target.value)} />
            </Campo>
            <div className="col-span-2">
              <Campo etiqueta="Nombre" htmlFor="ind-name">
                <Input id="ind-name" className="h-9" value={f.name} onChange={(e) => cambiar("name", e.target.value)} />
              </Campo>
            </div>
          </div>
          <Campo etiqueta="Descripción" htmlFor="ind-desc">
            <Textarea id="ind-desc" rows={2} value={f.description} onChange={(e) => cambiar("description", e.target.value)} />
          </Campo>
          <Campo etiqueta="Fórmula o forma de cálculo" htmlFor="ind-form">
            <Input id="ind-form" className="h-9" value={f.formula} onChange={(e) => cambiar("formula", e.target.value)} placeholder="Ej. accesos con registro ÷ accesos totales" />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Unidad" htmlFor="ind-unit" ayuda={AYUDAS.indicador.unidad}>
              <Input id="ind-unit" className="h-9" value={f.unit} onChange={(e) => cambiar("unit", e.target.value)} />
            </Campo>
            <Campo etiqueta="Meta" htmlFor="ind-meta" ayuda={AYUDAS.indicador.meta}>
              <Input id="ind-meta" className="h-9" inputMode="decimal" value={f.target} onChange={(e) => cambiar("target", e.target.value)} />
            </Campo>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Dirección" ayuda={AYUDAS.indicador.direccion}>
              <Lista etiqueta="Dirección" valor={f.direction} opciones={DIRECCIONES_INDICADOR} onCambio={(v) => v && cambiar("direction", v)} />
            </Campo>
            <Campo etiqueta="Frecuencia" ayuda={AYUDAS.indicador.frecuencia}>
              <Lista etiqueta="Frecuencia" valor={f.frequency} opciones={FRECUENCIAS} onCambio={(v) => v && cambiar("frequency", v)} />
            </Campo>
          </div>
          <Campo etiqueta="Recomendación (opcional)">
            <Lista etiqueta="Recomendación del indicador" valor={f.recommendation_id} vacio="Sin recomendación" opciones={recsOpciones}
              onCambio={(v) => cambiar("recommendation_id", v)} />
          </Campo>
          <Campo etiqueta="Escenario de riesgo (opcional)">
            <Lista etiqueta="Escenario del indicador" valor={f.risk_scenario_id} vacio="Sin escenario" opciones={escOpciones}
              onCambio={(v) => cambiar("risk_scenario_id", v)} />
          </Campo>
          <label className="flex items-center gap-2 text-[13px] text-pn-texto">
            <Checkbox checked={f.active} onCheckedChange={(v) => cambiar("active", !!v)} aria-label="Indicador activo" />
            Activo (se sigue midiendo)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" className="h-9 text-[13px]" onClick={p.onCerrar}>Cancelar</Button>
            <Button type="submit" disabled={guardando} className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90">Guardar</Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function FormularioMedicion(p: PropsSeccion & { ind: Indicador; onCerrar: () => void }) {
  const { ind } = p;
  const { toast } = useToast();
  const hoy = hoyMx();
  const [f, setF] = useState({ period_start: hoy, period_end: hoy, value: "", data_source: "", notes: "" });
  const [guardando, setGuardando] = useState(false);
  const cambiar = <K extends keyof typeof f>(k: K, v: string) => setF((x) => ({ ...x, [k]: v }));

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const valor = numero(f.value);
    if (valor == null || valor === "error") { toast({ title: "Escribe el valor medido como número.", variant: "destructive" }); return; }
    if (!f.period_start || !f.period_end) { toast({ title: "Indica el periodo medido.", variant: "destructive" }); return; }
    setGuardando(true);
    try {
      await registrarMedicion(p.sb, {
        indicator_id: ind.id, period_start: f.period_start, period_end: f.period_end, value: valor,
        data_source: f.data_source || null, notes: f.notes || null,
      });
      toast({ title: "Medición registrada" });
      p.onCerrar();
      await p.recargar();
    } catch (err) {
      const m = mensajeError(err, "No se pudo registrar la medición");
      toast({ title: m.startsWith("Ya existe") ? "Ya hay una medición de este indicador que empieza en esa fecha." : m, variant: "destructive" });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) p.onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">Registrar medición</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">{ind.code} · {ind.name}. Las mediciones no se editan: si hay un error, registra otra con una nota.</SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Inicio del periodo" htmlFor="m-ini">
              <Input id="m-ini" type="date" className="h-9" value={f.period_start} onChange={(e) => cambiar("period_start", e.target.value)} />
            </Campo>
            <Campo etiqueta="Fin del periodo" htmlFor="m-fin">
              <Input id="m-fin" type="date" className="h-9" value={f.period_end} onChange={(e) => cambiar("period_end", e.target.value)} />
            </Campo>
          </div>
          <Campo etiqueta={`Valor${ind.unit ? ` (${ind.unit})` : ""}`} htmlFor="m-valor">
            <Input id="m-valor" className="h-9" inputMode="decimal" value={f.value} onChange={(e) => cambiar("value", e.target.value)} />
          </Campo>
          <Campo etiqueta="Fuente del dato" htmlFor="m-fuente">
            <Input id="m-fuente" className="h-9" value={f.data_source} onChange={(e) => cambiar("data_source", e.target.value)} placeholder="Ej. bitácora de accesos del cliente" />
          </Campo>
          <Campo etiqueta="Notas" htmlFor="m-notas">
            <Textarea id="m-notas" rows={2} value={f.notes} onChange={(e) => cambiar("notes", e.target.value)} />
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
