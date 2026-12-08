// Ficha de un elemento (Documento 04 §13, D-P6): estado de un toque, datos fijos según el tipo y nota.
// La usan el mapa exterior y el croquis interior.

import { useEffect, useState } from "react";
import { AlertTriangle, Flag } from "lucide-react";
import { FotosElemento } from "./FotosElemento";
import { CatalogoCamaras, useCatalogoCamaras } from "./CatalogoCamaras";
import {
  avisosElemento, CONDICION_INFO, CONDICIONES, defSimbolo, FICHAS, SITUACION_ETIQUETA, SITUACIONES,
  type Campo, type DatosElemento, type Ficha, type TipoSimbolo,
} from "@/lib/plano/simbolos";
import { opticaCamara, resumenOptica } from "@/lib/plano/camaraOptica";

const campo = "w-full rounded-md border border-pn-borde bg-white px-2.5 py-2 text-[14px] text-pn-texto";
const etiqueta = "mb-1 block text-[12px] font-medium text-pn-sub";

/** Número con decimales: guarda el texto mientras se escribe ("2." no se pierde al teclear 2.8). */
function CampoNumero({ valor, cambiar }: { valor?: number; cambiar: (v: number | undefined) => void }) {
  const [texto, setTexto] = useState(valor === undefined ? "" : String(valor));
  useEffect(() => {
    const n = Number(texto.replace(",", "."));
    if ((valor === undefined && texto.trim() !== "") || (valor !== undefined && n !== valor)) setTexto(valor === undefined ? "" : String(valor));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando el valor cambia desde fuera (p. ej. un perfil).
  }, [valor]);
  return (
    <input
      inputMode="decimal"
      value={texto}
      onChange={(e) => {
        const t = e.target.value.replace(",", ".");
        setTexto(t);
        const n = Number(t);
        if (t.trim() === "") cambiar(undefined);
        else if (Number.isFinite(n)) cambiar(n);
      }}
      className={campo}
    />
  );
}

/** Con muchas opciones (p. ej. un catálogo de cámaras) se puede filtrar escribiendo el modelo. */
const OPCIONES_CON_BUSCADOR = 30;

function CampoOpcion({ c, valor, cambiar }: { c: Extract<Campo, { tipo: "opcion" }>; valor: Ficha[string]; cambiar: (v: Ficha[string]) => void }) {
  const [filtro, setFiltro] = useState("");
  const actual = typeof valor === "string" ? valor : "";
  const buscador = c.opciones.length > OPCIONES_CON_BUSCADOR;
  const palabras = filtro.toLowerCase().split(/\s+/).filter(Boolean);
  let opciones = palabras.length ? c.opciones.filter((o) => palabras.every((p) => o.toLowerCase().includes(p))) : c.opciones;
  // Un valor guardado que ya no está en la lista (p. ej. catálogo no cargado en este equipo) se sigue mostrando.
  if (actual && !opciones.includes(actual)) opciones = [actual, ...opciones];
  return (
    <label className="block">
      <span className={etiqueta}>{c.etiqueta}</span>
      {buscador && (
        <input
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          placeholder={`Buscar entre ${c.opciones.length} (modelo, MP, mm…)`}
          aria-label={`Buscar ${c.etiqueta.toLowerCase()}`}
          className={`${campo} mb-1`}
        />
      )}
      <select value={actual} onChange={(e) => cambiar(e.target.value || undefined)} className={campo}>
        <option value="">{palabras.length ? `${opciones.length - (actual ? 1 : 0)} coincidencias…` : "Elegir…"}</option>
        {opciones.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

function CampoFicha({ c, valor, cambiar }: { c: Campo; valor: Ficha[string]; cambiar: (v: Ficha[string]) => void }) {
  if (c.tipo === "opcion") return <CampoOpcion c={c} valor={valor} cambiar={cambiar} />;
  if (c.tipo === "numero") {
    return (
      <label className="block">
        <span className={etiqueta}>{c.etiqueta}</span>
        <div className="flex items-center gap-1.5">
          <CampoNumero valor={typeof valor === "number" ? valor : undefined} cambiar={cambiar} />
          <span className="text-[13px] text-pn-sub">{c.unidad}</span>
        </div>
      </label>
    );
  }
  if (c.tipo === "fecha") {
    return (
      <label className="block">
        <span className={etiqueta}>{c.etiqueta}</span>
        <input type="date" value={typeof valor === "string" ? valor : ""} onChange={(e) => cambiar(e.target.value || undefined)} className={campo} />
      </label>
    );
  }
  return (
    <div>
      <span className={etiqueta}>{c.etiqueta}</span>
      <div className="flex gap-1.5">
        {([[true, "Sí"], [false, "No"]] as const).map(([v, t]) => (
          <button
            key={t}
            type="button"
            aria-pressed={valor === v}
            onClick={() => cambiar(valor === v ? undefined : v)}
            className={`flex-1 rounded-md border px-3 py-2 text-[13px] ${valor === v ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto"}`}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FichaElemento({ tipo, datos, cambiar, onHallazgo }: { tipo: TipoSimbolo; datos: DatosElemento; cambiar: (c: Partial<DatosElemento>) => void; onHallazgo?: () => void }) {
  useCatalogoCamaras(); // las opciones de perfil cambian al cargar un catálogo
  const todos = FICHAS[tipo] ?? [];
  // Cámara: a la vista solo el modelo; los datos técnicos los llena el modelo y van plegados.
  const esCamara = tipo === "camara";
  const campos = esCamara ? todos.filter((c) => c.clave === "perfil") : todos;
  const tecnicos = esCamara ? todos.filter((c) => c.clave !== "perfil") : [];
  const avisos = avisosElemento(tipo, datos, new Date());
  const ficha = datos.ficha ?? {};
  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <span className={etiqueta}>Situación</span>
        <div className="grid grid-cols-3 gap-1" role="group" aria-label="Situación del elemento">
          {SITUACIONES.map((s) => {
            const activo = (datos.situacion ?? "existente") === s;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={activo}
                onClick={() => cambiar({ situacion: s === "existente" ? undefined : s })}
                className={`rounded-md border px-1 py-2 text-[12px] font-medium ${activo ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto"}`}
              >
                {SITUACION_ETIQUETA[s]}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <span className={etiqueta}>Estado</span>
        <div className="grid grid-cols-4 gap-1" role="group" aria-label="Estado del elemento">
          {CONDICIONES.map((c) => {
            const activo = datos.condicion === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={activo}
                onClick={() => cambiar({ condicion: activo ? undefined : c })}
                className="rounded-md border px-1 py-2 text-[12px] font-medium"
                style={activo ? { background: CONDICION_INFO[c].color, borderColor: CONDICION_INFO[c].color, color: "#fff" } : { borderColor: "#DCE1E6", color: "#172333" }}
              >
                {CONDICION_INFO[c].etiqueta}
              </button>
            );
          })}
        </div>
      </div>
      {campos.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {campos.map((c) => (
            <div key={c.clave} className={c.tipo === "opcion" && c.opciones.some((o) => o.length > 14) ? "col-span-2" : ""}>
              <CampoFicha c={c} valor={ficha[c.clave]} cambiar={(v) => cambiar({ ficha: { ...ficha, [c.clave]: v } })} />
              {esCamara && c.clave === "perfil" && (
                <div className="mt-1.5">
                  <CatalogoCamaras />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {tecnicos.length > 0 && (
        <details className="rounded-md border border-pn-borde px-2.5 py-2">
          <summary className="cursor-pointer text-[12.5px] text-pn-texto">
            Datos técnicos <span className="text-pn-sub">{resumenOptica(opticaCamara(ficha)) ? `· ${resumenOptica(opticaCamara(ficha)).split(" · ").slice(0, 2).join(" · ")}` : "· se llenan al elegir el modelo"}</span>
          </summary>
          <p className="mb-2 mt-1.5 text-[11.5px] text-pn-sub">Solo cámbialos si la ficha del fabricante dice otra cosa.</p>
          <div className="grid grid-cols-2 gap-2">
            {tecnicos.map((c) => (
              <div key={c.clave} className={c.tipo === "opcion" && c.opciones.some((o) => o.length > 14) ? "col-span-2" : ""}>
                <CampoFicha c={c} valor={ficha[c.clave]} cambiar={(v) => cambiar({ ficha: { ...ficha, [c.clave]: v } })} />
              </div>
            ))}
          </div>
        </details>
      )}
      <label className="block">
        <span className={etiqueta}>Nota</span>
        <input
          value={datos.nota ?? ""}
          onChange={(e) => cambiar({ nota: e.target.value })}
          placeholder={defSimbolo(tipo).sensible ? "Ubicación, marca o modelo" : "Observaciones"}
          className={campo}
        />
      </label>
      <FotosElemento fotos={datos.fotos ?? []} cambiar={(fotos) => cambiar({ fotos })} descripcion={`Plano · ${defSimbolo(tipo).etiqueta}${datos.nota ? ` · ${datos.nota}` : ""}`} />
      {onHallazgo && (
        <button type="button" onClick={onHallazgo} className="flex items-center justify-center gap-1.5 rounded-md border border-[#F1C5C0] bg-white px-3 py-2 text-[13px] font-medium text-pn-alerta">
          <Flag className="h-4 w-4" /> Marcar hallazgo en este elemento
        </button>
      )}
      {avisos.length > 0 && (
        <p className="flex items-start gap-1.5 rounded-md bg-[#FDECEA] px-2.5 py-2 text-[12.5px] text-pn-alerta" role="alert">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {avisos.join(" · ")}
        </p>
      )}
    </div>
  );
}
