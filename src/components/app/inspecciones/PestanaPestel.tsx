// Contexto PESTEL: seis dimensiones con sus factores y fuentes formales.
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Aviso, BotonSecundario, Tarjeta } from "@/components/app/mdesr/ui";
import {
  AYUDAS, AVISO_PESTEL, DIMENSIONES_PESTEL, EFECTOS_PESTEL, HORIZONTES, INCERTIDUMBRES, MdesrError, TENDENCIAS, borrar, guardarFactor,
  type DimensionPestel, type FactorPestel,
} from "@/lib/mdesr";
import { Campo, Confirmar, Encabezados, ListaSimple, Requiere15, celda, fila, useEjecutar, type PropsPestana } from "./comun";
import { Fuentes, ligasDe } from "./Fuentes";

export function PestanaPestel(props: PropsPestana) {
  const { exp, ctx, editable, recargar } = props;
  const { ejecutar } = useEjecutar();
  const [form, setForm] = useState<{ dimension: DimensionPestel; id?: string } | null>(null);
  const [aBorrar, setABorrar] = useState<FactorPestel | null>(null);
  const sinFuente = exp.factores.filter((f) => f.has_statistics && f.review_status !== "descartada" && !ligasDe(exp, "pestel_factor_sources", f.id).length);

  return (
    <div>
      <Aviso>{AVISO_PESTEL}</Aviso>
      {sinFuente.length > 0 && (
        <Aviso tono="rojo">
          {sinFuente.length === 1 ? "Un factor incluye cifras" : `${sinFuente.length} factores incluyen cifras`} sin fuente ({sinFuente.map((f) => f.title).join("; ")}).
          Esto impide enviar a revisión: liga la fuente o quita la marca «Incluye cifras».
        </Aviso>
      )}
      {DIMENSIONES_PESTEL.map((dim) => {
        const factores = exp.factores.filter((f) => f.dimension === dim.id).sort((a, b) => b.relevance - a.relevance || a.title.localeCompare(b.title));
        return (
          <Tarjeta key={dim.id} titulo={`${dim.letra} · ${dim.label}`} descripcion={dim.ayuda}
            acciones={editable ? (
              <BotonSecundario onClick={() => setForm({ dimension: dim.id })}><Plus className="h-3.5 w-3.5" /> Agregar factor</BotonSecundario>
            ) : null}>
            {factores.length === 0 ? <p className="text-[12px] text-pn-sub">Sin factores en esta dimensión.</p> : (
              <div className="-mx-4 overflow-x-auto">
                <table className="w-full text-[12px]">
                  <Encabezados titulos={["Factor", "Evidencia o fuente", "Efecto posible", "Incertidumbre", "Implicación", "Relevancia", ""]} />
                  <tbody>
                    {factores.map((f) => {
                      const nFuentes = ligasDe(exp, "pestel_factor_sources", f.id).length;
                      return (
                        <tr key={f.id} className={fila}>
                          <td className={celda}>
                            <div className="font-medium text-pn-texto">{f.title}</div>
                            <div className="text-pn-sub">{f.description}</div>
                            {f.has_statistics && <div className={`text-[11px] ${nFuentes ? "text-pn-sub" : "font-semibold text-red-700"}`}>Incluye cifras{nFuentes ? "" : " · sin fuente"}</div>}
                          </td>
                          <td className={celda}>
                            {f.evidence_note || "—"}
                            {nFuentes > 0 && <div className="text-[11px] text-pn-sub">{nFuentes} {nFuentes === 1 ? "fuente formal" : "fuentes formales"}</div>}
                          </td>
                          <td className={celda}>{EFECTOS_PESTEL.label(f.effect)}</td>
                          <td className={celda}>{f.uncertainty ? INCERTIDUMBRES.label(f.uncertainty) : "—"}</td>
                          <td className={celda}>{f.implication || "—"}</td>
                          <td className={`${celda} tnum`}>{f.relevance}</td>
                          <td className={`${celda} whitespace-nowrap`}>
                            <button type="button" className="mr-2 text-pn-navy" aria-label={`${editable ? "Editar" : "Ver"} ${f.title}`}
                              onClick={() => setForm({ dimension: f.dimension, id: f.id })}><Pencil className="h-3.5 w-3.5" /></button>
                            {editable && (
                              <button type="button" className="text-red-700" aria-label={`Borrar ${f.title}`} onClick={() => setABorrar(f)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        );
      })}
      {form && <FormularioFactor {...props} dimension={form.dimension} factorId={form.id} onCerrar={() => setForm(null)} onCreado={(id) => setForm({ ...form, id })} />}
      <Confirmar abierto={!!aBorrar} titulo="¿Borrar el factor?" peligro accion="Borrar"
        descripcion={`Se borra «${aBorrar?.title ?? ""}» y sus ligas con fuentes.`} onCerrar={() => setABorrar(null)}
        onConfirmar={() => {
          const f = aBorrar;
          setABorrar(null);
          if (f) void ejecutar(async () => { await borrar(ctx.sb, "pestel_factors", f.id); await recargar(); }, "Factor borrado");
        }} />
    </div>
  );
}

function FormularioFactor({
  exp, ctx, editable, recargar, dimension, factorId, onCerrar, onCreado,
}: PropsPestana & { dimension: DimensionPestel; factorId?: string; onCerrar: () => void; onCreado: (id: string) => void }) {
  const extras = exp.extras.columnas;
  const ed15 = editable && extras;
  const { ejecutar, ocupado } = useEjecutar();
  const actual = factorId ? exp.factores.find((f) => f.id === factorId) : undefined;
  const [f, setF] = useState<Partial<FactorPestel>>(() => actual ?? {
    dimension, title: "", description: "", effect: "amenaza", relevance: 3, has_statistics: false,
  });
  const cambiar = <K extends keyof FactorPestel>(k: K, v: FactorPestel[K] | null) => setF((x) => ({ ...x, [k]: v }));

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    let nuevo = "";
    const ok = await ejecutar(async () => {
      if (!f.title?.trim() || !f.description?.trim()) throw new MdesrError("Escribe el factor y su descripción.");
      nuevo = await guardarFactor(ctx.sb, {
        ...f, id: factorId, assessment_id: exp.diagnostico.id, dimension: f.dimension ?? dimension, title: f.title, description: f.description,
      }, exp.extras);
      await recargar();
    }, factorId ? "Factor guardado" : "Factor agregado");
    if (ok && !factorId && nuevo) onCreado(nuevo); // sigue abierto para ligar fuentes
    else if (ok) onCerrar();
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{factorId ? "Factor PESTEL" : "Nuevo factor PESTEL"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">{AVISO_PESTEL}</SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <fieldset disabled={!editable} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <Campo etiqueta="Dimensión" ayuda={DIMENSIONES_PESTEL.find((x) => x.id === (f.dimension ?? dimension))?.ayuda ?? AYUDAS.pestel.dimension}>
                <ListaSimple etiqueta="Dimensión" valor={f.dimension ?? dimension} opciones={DIMENSIONES_PESTEL} disabled={!editable}
                  onCambio={(v) => cambiar("dimension", (v ?? dimension) as DimensionPestel)} />
              </Campo>
              <Campo id="pf-rel" etiqueta="Relevancia (1 a 5)" ayuda={AYUDAS.pestel.relevancia}>
                <Input id="pf-rel" type="number" min={1} max={5} className="h-9" value={f.relevance ?? 3}
                  onChange={(e) => cambiar("relevance", Math.min(5, Math.max(1, Number(e.target.value) || 1)))} />
              </Campo>
            </div>
            <Campo id="pf-tit" etiqueta="Factor" ayuda={AYUDAS.pestel.factor}><Input id="pf-tit" className="h-9" value={f.title ?? ""} onChange={(e) => cambiar("title", e.target.value)} /></Campo>
            <Campo id="pf-desc" etiqueta="Descripción"><Textarea id="pf-desc" rows={2} value={f.description ?? ""} onChange={(e) => cambiar("description", e.target.value)} /></Campo>
            <div className="grid gap-3 md:grid-cols-3">
              <Campo etiqueta="Efecto posible" ayuda={AYUDAS.pestel.efecto}>
                <ListaSimple etiqueta="Efecto posible" valor={f.effect ?? "amenaza"} opciones={EFECTOS_PESTEL} disabled={!editable}
                  onCambio={(v) => cambiar("effect", (v ?? "neutral") as FactorPestel["effect"])} />
              </Campo>
              <Campo etiqueta="Horizonte" ayuda={AYUDAS.pestel.horizonte}>
                <ListaSimple etiqueta="Horizonte" valor={f.time_horizon ?? null} opciones={HORIZONTES} vacio="Sin indicar" disabled={!editable}
                  onCambio={(v) => cambiar("time_horizon", v)} />
              </Campo>
              <Campo etiqueta="Tendencia" ayuda={AYUDAS.pestel.tendencia}>
                <ListaSimple etiqueta="Tendencia" valor={f.trend ?? null} opciones={TENDENCIAS} vacio="Sin indicar" disabled={!editable}
                  onCambio={(v) => cambiar("trend", v)} />
              </Campo>
            </div>
          </fieldset>
          <fieldset disabled={!ed15} className="space-y-3 rounded-md border border-pn-borde p-3">
            <legend className="px-1 text-[12px] font-medium text-pn-texto">Lectura para el inmueble <Requiere15 activo={extras} /></legend>
            <Campo id="pf-ev" etiqueta="Evidencia o fuente" ayuda={AYUDAS.pestel.evidencia}><Textarea id="pf-ev" rows={2} value={f.evidence_note ?? ""} onChange={(e) => cambiar("evidence_note", e.target.value)} /></Campo>
            <div className="grid gap-3 md:grid-cols-[180px_1fr]">
              <Campo etiqueta="Incertidumbre" ayuda={AYUDAS.pestel.incertidumbre}>
                <ListaSimple etiqueta="Incertidumbre" valor={f.uncertainty ?? null} opciones={INCERTIDUMBRES} vacio="Sin indicar" disabled={!ed15}
                  onCambio={(v) => cambiar("uncertainty", v as FactorPestel["uncertainty"])} />
              </Campo>
              <Campo id="pf-imp" etiqueta="Implicación para el inmueble" ayuda={AYUDAS.pestel.implicacion}>
                <Textarea id="pf-imp" rows={2} value={f.implication ?? ""} onChange={(e) => cambiar("implication", e.target.value)} />
              </Campo>
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-[13px]">
            <Checkbox checked={!!f.has_statistics} disabled={!editable} aria-label="Incluye cifras" onCheckedChange={(v) => cambiar("has_statistics", !!v)} />
            Incluye cifras (necesita al menos una fuente formal)
          </label>
          {editable && (
            <div className="flex justify-end gap-2">
              <BotonSecundario onClick={onCerrar}>Cerrar</BotonSecundario>
              <Button type="submit" className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" disabled={ocupado}>Guardar factor</Button>
            </div>
          )}
        </form>
        <div className="mt-6">
          <h4 className="mb-2 text-[13px] font-semibold text-pn-texto">Fuentes formales</h4>
          {factorId
            ? <Fuentes exp={exp} ctx={ctx} editable={editable} recargar={recargar} tabla="pestel_factor_sources" registroId={factorId} />
            : <p className="text-[12px] text-pn-sub">Guarda el factor para ligar sus fuentes.</p>}
        </div>
        {!editable && <div className="mt-4 flex justify-end"><BotonSecundario onClick={onCerrar}>Cerrar</BotonSecundario></div>}
      </SheetContent>
    </Sheet>
  );
}
