// Selector de elementos por categoría, con la opción de crear elementos propios (con icono de la galería)
// y moverlos de apartado: arrastrándolos con el ratón o eligiendo el apartado en "Editar" (en el teléfono).
// Lo usan el mapa exterior y el croquis interior.

import { useState, type DragEvent } from "react";
import { ChevronDown, GripVertical, Pencil, Plus } from "lucide-react";
import { ICONOS } from "@/lib/plano/iconos";
import { GALERIA_ICONOS } from "@/lib/plano/iconosGaleria";
import { CATEGORIA_ETIQUETA, CATEGORIAS, defSimbolo, tiposDisponibles, type Categoria, type SimboloPersonal, type TipoSimbolo } from "@/lib/plano/simbolos";

const COLORES = ["#1D4ED8", "#5B21B6", "#C62828", "#1B7F3B", "#B45309", "#0F766E", "#334155"];
const MIME_ARRASTRE = "application/x-stratec-elemento";

export const Glifo = ({ tipo, tam = 20 }: { tipo: TipoSimbolo; tam?: number }) => {
  const d = defSimbolo(tipo);
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full px-1 font-bold text-white"
      style={{ background: d.color, minWidth: tam, height: tam, fontSize: d.glifo.length > 1 ? tam * 0.45 : tam * 0.55 }}
      aria-hidden="true"
    >
      {ICONOS[tipo] ? (
        <svg width={tam * 0.58} height={tam * 0.58} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <path d={ICONOS[tipo]} />
        </svg>
      ) : (
        d.glifo
      )}
    </span>
  );
};

type DatosPersonal = Omit<SimboloPersonal, "id">;

interface Props {
  activo: TipoSimbolo | null;
  elegir: (t: TipoSimbolo) => void;
  crear: (p: DatosPersonal) => void;
  /** Cambia un elemento propio (nombre, icono, color, apartado). */
  editar?: (id: string, cambios: Partial<DatosPersonal>) => void;
  /** Datos guardados de los elementos propios (para editarlos). */
  personales?: SimboloPersonal[];
}

const idPersonal = (t: TipoSimbolo) => (t.startsWith("personal:") ? t.slice(9) : null);

export function SelectorSimbolos({ activo, elegir, crear, editar, personales = [] }: Props) {
  const tipos = tiposDisponibles();
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({ proteccion_civil: true, acceso: true, seguridad: true, riesgo: true, personalizado: true });
  // Formulario: elemento nuevo (sin id) o edición de uno propio (con id).
  const [form, setForm] = useState<(DatosPersonal & { id?: string }) | null>(null);
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const [destino, setDestino] = useState<Categoria | null>(null);

  const abrirNuevo = (categoria: Categoria = "personalizado") => setForm({ etiqueta: "", glifo: "", color: COLORES[0], sensible: true, categoria, icono: undefined });
  const abrirEdicion = (id: string) => {
    const p = personales.find((x) => x.id === id);
    if (p) setForm({ ...p });
  };
  const soltarEn = (cat: Categoria, e: DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData(MIME_ARRASTRE) || arrastrando;
    setArrastrando(null);
    setDestino(null);
    if (id && editar) editar(id, { categoria: cat });
  };

  return (
    <div className="flex flex-col gap-2">
      {editar && personales.length > 0 && (
        <p className="text-[11.5px] text-pn-sub">Tus elementos se pueden arrastrar a otro apartado, o cambiar de apartado con el lápiz.</p>
      )}
      {CATEGORIAS.map((cat) => {
        const deCat = tipos.filter((t) => defSimbolo(t).categoria === cat);
        if (!deCat.length && cat !== "personalizado" && !arrastrando) return null;
        const recibe = !!arrastrando && destino === cat;
        return (
          <div
            key={cat}
            data-categoria={cat}
            onDragOver={(e) => {
              if (!arrastrando) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (destino !== cat) setDestino(cat);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null) && destino === cat) setDestino(null);
            }}
            onDrop={(e) => soltarEn(cat, e)}
            className={`rounded-md transition-colors ${arrastrando ? "border border-dashed p-1 " + (recibe ? "border-pn-navy bg-[#E8EEF6]" : "border-pn-borde") : ""}`}
          >
            <button
              type="button"
              onClick={() => setAbiertas((a) => ({ ...a, [cat]: !a[cat] }))}
              className="flex w-full items-center justify-between py-1 text-left text-[12px] font-semibold uppercase tracking-wide text-pn-sub"
              aria-expanded={abiertas[cat] || !!arrastrando}
            >
              {CATEGORIA_ETIQUETA[cat]}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${abiertas[cat] || arrastrando ? "" : "-rotate-90"}`} />
            </button>
            {(abiertas[cat] || !!arrastrando) && (
              <div className="grid grid-cols-2 gap-1.5">
                {deCat.map((t) => {
                  const d = defSimbolo(t);
                  const sel = activo === t;
                  const id = idPersonal(t);
                  const movible = !!id && !!editar;
                  return (
                    <div
                      key={t}
                      className={`relative flex ${arrastrando === id ? "opacity-40" : ""}`}
                      draggable={movible}
                      onDragStart={(e) => {
                        if (!id) return;
                        e.dataTransfer.setData(MIME_ARRASTRE, id);
                        e.dataTransfer.effectAllowed = "move";
                        setArrastrando(id);
                      }}
                      onDragEnd={() => {
                        setArrastrando(null);
                        setDestino(null);
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => elegir(t)}
                        aria-pressed={sel}
                        className={`flex min-h-[40px] w-full items-center gap-1.5 rounded-md border px-2 py-2 text-left text-[12.5px] font-medium leading-tight ${movible ? "pr-8" : ""} ${
                          sel ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto hover:bg-pn-calido"
                        }`}
                      >
                        {movible && <GripVertical className="-ml-1 h-3.5 w-3.5 shrink-0 cursor-grab opacity-50" aria-hidden />}
                        <Glifo tipo={t} />
                        <span className="min-w-0 [overflow-wrap:anywhere]">{d.etiqueta}</span>
                      </button>
                      {movible && (
                        <button
                          type="button"
                          onClick={() => abrirEdicion(id)}
                          aria-label={`Editar ${d.etiqueta}`}
                          title="Editar: nombre, icono, color y apartado"
                          className={`absolute right-0.5 top-1/2 flex h-8 w-7 -translate-y-1/2 items-center justify-center rounded ${sel ? "text-white" : "text-pn-sub hover:text-pn-texto"}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {cat === "personalizado" && !form && !arrastrando && (
                  <button
                    type="button"
                    onClick={() => abrirNuevo()}
                    className="col-span-2 flex items-center justify-center gap-1.5 rounded-md border border-dashed border-pn-acero px-2 py-2 text-[12.5px] text-pn-texto"
                  >
                    <Plus className="h-4 w-4" /> Crear un elemento
                  </button>
                )}
                {recibe && <p className="col-span-2 py-1 text-center text-[12px] font-medium text-pn-navy">Suelta aquí para moverlo a {CATEGORIA_ETIQUETA[cat]}</p>}
              </div>
            )}
          </div>
        );
      })}

      {form && (
        <FormularioElemento
          inicial={form}
          cancelar={() => setForm(null)}
          guardar={(datos) => {
            if (form.id && editar) editar(form.id, datos);
            else crear(datos);
            setForm(null);
          }}
        />
      )}
    </div>
  );
}

function FormularioElemento({ inicial, guardar, cancelar }: { inicial: DatosPersonal & { id?: string }; guardar: (d: DatosPersonal) => void; cancelar: () => void }) {
  const [f, setF] = useState(inicial);
  const vista = f.icono ? GALERIA_ICONOS.find((i) => i.clave === f.icono) : undefined;
  const letras = (f.glifo.trim() || f.etiqueta.trim().slice(0, 2)).toUpperCase();
  return (
    <form
      className="flex flex-col gap-2 rounded-md border border-pn-borde bg-pn-calido p-2.5"
      aria-label={inicial.id ? "Editar elemento" : "Elemento nuevo"}
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.etiqueta.trim()) return;
        guardar({ etiqueta: f.etiqueta.trim(), glifo: letras, color: f.color, sensible: f.sensible, categoria: f.categoria ?? "personalizado", icono: f.icono });
      }}
    >
      <div className="flex items-center gap-2">
        {/* Así se verá en el mapa */}
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ background: f.color, fontSize: letras.length > 1 ? 13 : 16 }} aria-hidden>
          {vista ? (
            <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
              <path d={vista.d} />
            </svg>
          ) : (
            letras || "?"
          )}
        </span>
        <span className="text-[12.5px] font-semibold text-pn-texto">{inicial.id ? "Editar elemento" : "Elemento nuevo"}</span>
      </div>
      <input
        autoFocus
        value={f.etiqueta}
        onChange={(e) => setF({ ...f, etiqueta: e.target.value })}
        placeholder="Nombre (ej. Intercomunicador, Lector biométrico)"
        aria-label="Nombre del elemento"
        className="w-full rounded-md border border-pn-borde bg-white px-2.5 py-2 text-[14px]"
      />
      <label className="flex flex-col gap-1">
        <span className="text-[12px] font-medium text-pn-sub">Apartado</span>
        <select value={f.categoria ?? "personalizado"} onChange={(e) => setF({ ...f, categoria: e.target.value as Categoria })} className="rounded-md border border-pn-borde bg-white px-2 py-2 text-[14px]">
          {CATEGORIAS.map((c) => (
            <option key={c} value={c}>{CATEGORIA_ETIQUETA[c]}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend className="mb-1 text-[12px] font-medium text-pn-sub">Icono</legend>
        <div className="grid max-h-[148px] grid-cols-[repeat(auto-fill,minmax(36px,1fr))] gap-1 overflow-y-auto rounded-md border border-pn-borde bg-white p-1" role="group" aria-label="Icono">
          <button
            type="button"
            onClick={() => setF({ ...f, icono: undefined })}
            aria-pressed={!f.icono}
            title="Sin icono: usar letras"
            aria-label="Sin icono: usar letras"
            className={`flex h-9 items-center justify-center rounded text-[12px] font-bold ${!f.icono ? "bg-pn-navy text-white" : "text-pn-texto hover:bg-pn-calido"}`}
          >
            Aa
          </button>
          {GALERIA_ICONOS.map((i) => (
            <button
              key={i.clave}
              type="button"
              onClick={() => setF({ ...f, icono: i.clave })}
              aria-pressed={f.icono === i.clave}
              aria-label={i.etiqueta}
              title={i.etiqueta}
              className={`flex h-9 items-center justify-center rounded ${f.icono === i.clave ? "bg-pn-navy text-white" : "text-pn-texto hover:bg-pn-calido"}`}
            >
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={i.d} />
              </svg>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        {!f.icono && (
          <input
            value={f.glifo}
            maxLength={2}
            onChange={(e) => setF({ ...f, glifo: e.target.value })}
            placeholder="Letras"
            aria-label="Una o dos letras para el ícono"
            className="w-20 rounded-md border border-pn-borde bg-white px-2.5 py-2 text-[14px] uppercase"
          />
        )}
        <div className="flex flex-wrap gap-1" role="group" aria-label="Color">
          {COLORES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setF({ ...f, color: c })}
              aria-label={`Color ${c}`}
              aria-pressed={f.color === c}
              className="h-7 w-7 rounded-full border-2"
              style={{ background: c, borderColor: f.color === c ? "#F59E0B" : "#fff" }}
            />
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-[12.5px]">
        <input type="checkbox" checked={f.sensible} onChange={(e) => setF({ ...f, sensible: e.target.checked })} className="h-4 w-4" />
        Es información sensible (no sale en el Programa Interno)
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={!f.etiqueta.trim()} className="rounded-md bg-pn-navy px-3 py-2 text-[13px] font-medium text-white disabled:opacity-50">
          {inicial.id ? "Guardar cambios" : "Guardar elemento"}
        </button>
        <button type="button" onClick={cancelar} className="rounded-md border border-pn-borde bg-white px-3 py-2 text-[13px]">Cancelar</button>
      </div>
    </form>
  );
}
