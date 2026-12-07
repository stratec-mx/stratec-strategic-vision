// Fuentes formales (information_sources) ligadas a un factor PESTEL o a una amenaza.
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AYUDAS, ALCANCES_GEO, CONFIABILIDAD, TIPOS_FUENTE, desligar, hoyMx, ligar, registrarFuente, type Expediente, type Fuente,
} from "@/lib/mdesr";
import { BotonSecundario } from "@/components/app/mdesr/ui";
import { Campo, ListaSimple, useEjecutar, type PropsPestana } from "./comun";

type Tabla = "pestel_factor_sources" | "threat_sources";

const FUENTE_VACIA = (projectId: string): Omit<Fuente, "id"> => ({
  project_id: projectId, institution: "", document_title: "", url: null, publication_date: null, period_covered: null,
  consulted_at: hoyMx(), geographic_scope: "estatal", reliability: "media", source_type: "oficial", notes: null,
});

export const ligasDe = (exp: Expediente, tabla: Tabla, registroId: string) =>
  (tabla === "pestel_factor_sources" ? exp.factorFuentes : exp.amenazaFuentes).filter((l) => l.a === registroId);

export function Fuentes({
  exp, ctx, editable, recargar, tabla, registroId,
}: Pick<PropsPestana, "exp" | "ctx" | "editable" | "recargar"> & { tabla: Tabla; registroId: string }) {
  const { sb } = ctx;
  const { ejecutar, ocupado } = useEjecutar();
  const ligadas = ligasDe(exp, tabla, registroId);
  const [existente, setExistente] = useState<string | null>(null);
  const [detalle, setDetalle] = useState("");
  const [nueva, setNueva] = useState<Omit<Fuente, "id"> | null>(null);
  const disponibles = exp.fuentes.filter((f) => !ligadas.some((l) => l.b === f.id));

  const ligarExistente = () => ejecutar(async () => {
    if (!existente) return;
    await ligar(sb, tabla, registroId, existente, detalle);
    setExistente(null);
    setDetalle("");
    await recargar();
  }, "Fuente ligada");

  const crearYLigar = () => ejecutar(async () => {
    if (!nueva) return;
    const id = await registrarFuente(sb, nueva);
    await ligar(sb, tabla, registroId, id, detalle);
    setNueva(null);
    setDetalle("");
    await recargar();
  }, "Fuente registrada y ligada");

  const quitar = (fuenteId: string) => ejecutar(async () => {
    await desligar(sb, tabla, registroId, fuenteId);
    await recargar();
  }, "Fuente quitada");

  const cambiar = <K extends keyof Omit<Fuente, "id">>(k: K, v: Omit<Fuente, "id">[K]) => setNueva((x) => (x ? { ...x, [k]: v } : x));

  return (
    <div className="space-y-2">
      {ligadas.length === 0 ? <p className="text-[12px] text-pn-sub">Sin fuentes ligadas.</p> : (
        <ul className="space-y-1 text-[12px]">
          {ligadas.map((l) => {
            const f = exp.fuentes.find((x) => x.id === l.b);
            return (
              <li key={l.b} className="flex items-start justify-between gap-2 rounded-md bg-pn-calido px-2 py-1">
                <span>
                  <span className="font-medium text-pn-texto">{f ? `${f.institution} — ${f.document_title}` : "Fuente sin acceso"}</span>
                  {f && <span className="text-pn-sub"> · confiabilidad {CONFIABILIDAD.label(f.reliability).toLowerCase()} · consultada {f.consulted_at}</span>}
                  {l.detalle && <span className="block text-pn-sub">{l.detalle}</span>}
                </span>
                {editable && (
                  <button type="button" aria-label="Quitar fuente" className="text-pn-sub hover:text-red-700" onClick={() => void quitar(l.b)}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editable && !nueva && (
        <div className="flex flex-wrap items-end gap-2">
          {disponibles.length > 0 && (
            <>
              <div className="min-w-[220px] flex-1">
                <ListaSimple etiqueta="Fuente registrada" valor={existente} onCambio={setExistente} vacio="Elige una fuente registrada"
                  opciones={disponibles.map((f) => ({ id: f.id, label: `${f.institution} — ${f.document_title}` }))} />
              </div>
              <Input className="h-9 w-48" aria-label="Página, tabla o dato citado" placeholder="Página, tabla o dato" value={detalle}
                onChange={(e) => setDetalle(e.target.value)} />
              <Button type="button" className="h-9 bg-pn-navy text-[12px]" disabled={ocupado || !existente} onClick={() => void ligarExistente()}>Ligar</Button>
            </>
          )}
          <BotonSecundario onClick={() => setNueva(FUENTE_VACIA(exp.diagnostico.project_id))}><Plus className="h-3.5 w-3.5" /> Nueva fuente</BotonSecundario>
        </div>
      )}
      {editable && nueva && (
        <div className="space-y-2 rounded-md border border-pn-borde p-3">
          <div className="grid gap-2 md:grid-cols-2">
            <Campo id="fu-inst" etiqueta="Institución"><Input id="fu-inst" className="h-9" value={nueva.institution} onChange={(e) => cambiar("institution", e.target.value)} /></Campo>
            <Campo id="fu-doc" etiqueta="Título del documento"><Input id="fu-doc" className="h-9" value={nueva.document_title} onChange={(e) => cambiar("document_title", e.target.value)} /></Campo>
            <Campo id="fu-url" etiqueta="Liga (opcional)"><Input id="fu-url" className="h-9" value={nueva.url ?? ""} onChange={(e) => cambiar("url", e.target.value || null)} /></Campo>
            <Campo id="fu-per" etiqueta="Periodo que cubre" ayuda={AYUDAS.fuente.periodo}><Input id="fu-per" className="h-9" value={nueva.period_covered ?? ""} onChange={(e) => cambiar("period_covered", e.target.value || null)} /></Campo>
            <Campo id="fu-pub" etiqueta="Fecha de publicación"><Input id="fu-pub" type="date" className="h-9" value={nueva.publication_date ?? ""} onChange={(e) => cambiar("publication_date", e.target.value || null)} /></Campo>
            <Campo id="fu-con" etiqueta="Fecha de consulta"><Input id="fu-con" type="date" className="h-9" value={nueva.consulted_at} onChange={(e) => cambiar("consulted_at", e.target.value)} /></Campo>
            <Campo etiqueta="Alcance geográfico" ayuda={AYUDAS.fuente.alcance}><ListaSimple etiqueta="Alcance geográfico" valor={nueva.geographic_scope} opciones={ALCANCES_GEO} onCambio={(v) => cambiar("geographic_scope", v ?? "estatal")} /></Campo>
            <Campo etiqueta="Confiabilidad" ayuda={AYUDAS.fuente.confiabilidad}><ListaSimple etiqueta="Confiabilidad" valor={nueva.reliability} opciones={CONFIABILIDAD} onCambio={(v) => cambiar("reliability", (v ?? "media") as Fuente["reliability"])} /></Campo>
            <Campo etiqueta="Tipo de fuente"><ListaSimple etiqueta="Tipo de fuente" valor={nueva.source_type} opciones={TIPOS_FUENTE} onCambio={(v) => cambiar("source_type", v ?? "oficial")} /></Campo>
            <Campo id="fu-det" etiqueta="Página, tabla o dato citado"><Input id="fu-det" className="h-9" value={detalle} onChange={(e) => setDetalle(e.target.value)} /></Campo>
          </div>
          <div className="flex gap-2">
            <Button type="button" className="h-8 bg-pn-navy text-[12px]" disabled={ocupado || !nueva.institution.trim() || !nueva.document_title.trim()}
              onClick={() => void crearYLigar()}>Guardar y ligar</Button>
            <BotonSecundario onClick={() => setNueva(null)}>Cancelar</BotonSecundario>
          </div>
        </div>
      )}
    </div>
  );
}
