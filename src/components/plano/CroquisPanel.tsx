// Panel lateral del croquis: niveles, opciones de dibujo y propiedades de lo seleccionado.

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowUpDown, ChevronDown, ChevronUp, Copy, FlipHorizontal2, Plus, RotateCw, Trash2 } from "lucide-react";
import { MenuTipo } from "./MenuTipo";
import { IconoAbertura } from "./IconoAbertura";
import {
  CLASES_ABERTURA, ETIQUETA_ABERTURA, borrarEspacio, ETIQUETA_ESCALERA, TIPOS_ESCALERA, cambiarAbertura, cambiarClaseAbertura,
  cambiarEscalera, cambiarEspacio, cambiarClaseMuro, cambiarGrosor, claseAbertura, claseMuro, escaleraInicial, fijarLargo, largoMuro,
  medidasEscalera, nivelVacio, poligonoEspacio, replicarNivel, seSaleDelPredio, superficie, TIPO_ESPACIO_ETIQUETA,
  TIPOS_EXTERIOR, TIPOS_INTERIOR, type ClaseAbertura, type Croquis, type Nivel, type P, type TipoEscalera, type TipoEspacio,
} from "@/lib/plano/croquis";
import { aplicarFichaCamara, necesidadCamara, opticaCamara, usarModelo } from "@/lib/plano/camaraOptica";
import { LeyendaDori } from "./LeyendaDori";
import { Apartado } from "./SeccionPlegable";
import type { SeccionCroquis } from "./secciones";
import { BotonBorrar, BotonCerrarFicha } from "./BotonesPanel";
import { ModeloParaCono } from "./ModeloParaCono";
import { LEYENDA_MEDIDAS } from "@/lib/plano/geo";
import { SIMBOLOS } from "@/lib/plano/simbolos";
import type { Seleccion } from "./CroquisDibujo";
import { FichaElemento } from "./FichaElemento";

const fmt = (m: number, d = 2) => m.toLocaleString("es-MX", { minimumFractionDigits: d, maximumFractionDigits: d });

const campo = "w-full rounded-md border border-pn-borde bg-white px-2.5 py-2 text-[14px] text-pn-texto";
const etiqueta = "mb-1 block text-[12px] font-medium text-pn-sub";

/** Cuánto sube o baja cada clic, flecha o paso de la rueda, según la unidad. */
const SALTO: Record<string, number> = { m: 0.05, cm: 1, "°": 5, "%": 0.5 };

/**
 * Campo numérico: se aplica al salir o con Enter, y tiene botones ▲ ▼. Con el puntero encima,
 * la rueda del ratón y las flechas del teclado también suben o bajan (Shift: pasos 10 veces más grandes).
 */
function Numero({ valor, onCambio, paso = 0.01, min, max, salto, sufijo, etiquetaAria }: { valor: number; onCambio: (v: number) => void; paso?: number; min?: number; max?: number; salto?: number; sufijo?: string; etiquetaAria: string }) {
  const redondo = (v: number) => Math.round(v * 100) / 100;
  const [texto, setTexto] = useState(String(redondo(valor)));
  useEffect(() => setTexto(String(redondo(valor))), [valor]);
  const caja = useRef<HTMLDivElement>(null);
  const aplicar = () => {
    const v = Number(texto.replace(",", "."));
    if (Number.isFinite(v) && (min === undefined || v >= min)) onCambio(v);
    else setTexto(String(redondo(valor)));
  };
  const s = salto ?? SALTO[sufijo ?? ""] ?? 0.1;
  // La referencia siempre ve el valor y la función más nuevos (la rueda se registra una vez).
  const ultimo = useRef({ valor, onCambio, s, min, max });
  ultimo.current = { valor, onCambio, s, min, max };
  const mover = (veces: number) => {
    const u = ultimo.current;
    let v = redondo(Math.round((u.valor + veces * u.s) / u.s) * u.s);
    if (u.min !== undefined) v = Math.max(u.min, v);
    if (u.max !== undefined) v = Math.min(u.max, v);
    if (v !== redondo(u.valor)) u.onCambio(v);
  };
  const moverRef = useRef(mover);
  moverRef.current = mover;
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const rueda = (e: WheelEvent) => {
      if (!e.deltaY) return;
      e.preventDefault();
      moverRef.current((e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 10 : 1));
    };
    el.addEventListener("wheel", rueda, { passive: false });
    return () => el.removeEventListener("wheel", rueda);
  }, []);
  const flecha = "flex h-[19px] w-7 items-center justify-center border-pn-borde text-pn-sub hover:bg-pn-calido hover:text-pn-texto active:bg-pn-borde";
  return (
    <div className="flex items-center gap-1.5">
      <div ref={caja} className="flex min-w-0 flex-1 items-stretch" title="Usa ▲ ▼, la rueda del ratón o las flechas del teclado">
        <input
          aria-label={etiquetaAria}
          inputMode="decimal"
          step={paso}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onBlur={aplicar}
          onKeyDown={(e) => {
            if (e.key === "Enter") aplicar();
            else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              mover((e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1));
            }
          }}
          className={`${campo} min-w-0 rounded-r-none`}
        />
        <div className="flex flex-col overflow-hidden rounded-r-md border border-l-0 border-pn-borde bg-white">
          <button type="button" tabIndex={-1} aria-label={`Subir ${etiquetaAria.toLowerCase()}`} onClick={() => mover(1)} className={`${flecha} border-b`}>
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button type="button" tabIndex={-1} aria-label={`Bajar ${etiquetaAria.toLowerCase()}`} onClick={() => mover(-1)} className={flecha}>
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {sufijo && <span className="text-[13px] text-pn-sub">{sufijo}</span>}
    </div>
  );
}

interface Props {
  /** Sección a la vista (una a la vez). */
  seccion: SeccionCroquis;
  croquis: Croquis;
  nivel: Nivel;
  setNivelId: (id: string) => void;
  seleccion: Seleccion;
  setSeleccion: (s: Seleccion) => void;
  aplicarNivel: (f: (n: Nivel) => Nivel) => void;
  aplicarCroquis: (f: (c: Croquis) => Croquis) => void;
  borrarSeleccion: () => void;
  grosor: number;
  setGrosor: (g: number) => void;
  angulos: boolean;
  setAngulos: (v: boolean) => void;
  conIman: boolean;
  setConIman: (v: boolean) => void;
  /** Girar escaleras con la manija sin saltos de 15°. */
  giroLibre?: boolean;
  setGiroLibre?: (v: boolean) => void;
  predio?: P[];
  /** Hay predio en el mapa para poner la imagen satelital debajo del croquis. */
  hayImagen?: boolean;
  satelite?: boolean;
  setSatelite?: (v: boolean) => void;
  /** Opacidad del satélite, de 10 a 100. */
  opacidadSat?: number;
  setOpacidadSat?: (v: number) => void;
  /** Cuántos espacios hay elegidos juntos (Shift). */
  cuantosEspacios?: number;
  espaciosElegidos?: string[];
  onHallazgo?: (simboloId: string) => void;
}

const botonSec = "flex items-center gap-1.5 rounded-md border border-pn-borde px-3 py-2 text-[13px]";

export function CroquisPanel(p: Props) {
  const { croquis, nivel, seleccion, aplicarNivel, aplicarCroquis } = p;
  const niveles = [...croquis.niveles].sort((a, b) => b.nivelPiso - a.nivelPiso);
  const total = nivel.espacios.reduce((s, e) => s + superficie(poligonoEspacio(nivel, e)), 0);
  const fuera = p.predio ? seSaleDelPredio(nivel, p.predio) : false;

  const agregarNivel = () => {
    const tope = Math.max(...croquis.niveles.map((n) => n.nivelPiso + n.altura));
    const n = nivelVacio(`Nivel ${croquis.niveles.length}`, Math.round(tope * 100) / 100);
    aplicarCroquis((c) => ({ ...c, niveles: [...c.niveles, n] }));
    p.setNivelId(n.id);
  };
  const replicar = () => {
    const antes = new Set(croquis.niveles.map((n) => n.id));
    const tope = Math.round(Math.max(...croquis.niveles.map((n) => n.nivelPiso + n.altura)) * 100) / 100;
    const r = replicarNivel(croquis, nivel.id, `${nivel.nombre} (copia)`);
    const nuevo = r.niveles.find((n) => !antes.has(n.id))?.id;
    // La copia queda encima del nivel más alto.
    aplicarCroquis(() => ({ ...r, niveles: r.niveles.map((n) => (n.id === nuevo ? { ...n, nivelPiso: tope } : n)) }));
    if (nuevo) p.setNivelId(nuevo);
  };
  const borrarNivel = () => {
    if (croquis.niveles.length <= 1) return;
    const vacio = !nivel.muros.length && !nivel.simbolos.length && !nivel.escaleras.length;
    if (!vacio && !window.confirm(`¿Borrar el nivel “${nivel.nombre}” con todo su croquis?`)) return;
    const otro = croquis.niveles.find((n) => n.id !== nivel.id)!;
    aplicarCroquis((c) => ({
      ...c,
      niveles: c.niveles
        .filter((n) => n.id !== nivel.id)
        .map((n) => ({ ...n, escaleras: n.escaleras.map((s) => (s.nivelDestino === nivel.id ? { ...s, nivelDestino: undefined, enlace: undefined } : s)) })),
    }));
    p.setNivelId(otro.id);
  };

  return (
    <div className="flex flex-col gap-3">
      {p.seccion === "niveles" && (
      <Apartado
        titulo={`${croquis.niveles.length} ${croquis.niveles.length === 1 ? "nivel" : "niveles"}`}
        acciones={
            <div className="flex gap-1">
              <button type="button" onClick={agregarNivel} className="flex items-center gap-1 rounded-md border border-pn-borde px-2 py-1.5 text-[12px]" title="Agregar nivel">
                <Plus className="h-3.5 w-3.5" /> Nivel
              </button>
              <button type="button" onClick={replicar} className="flex items-center gap-1 rounded-md border border-pn-borde px-2 py-1.5 text-[12px]" title="Copiar este nivel para pisos iguales">
                <Copy className="h-3.5 w-3.5" /> Replicar planta
              </button>
            </div>
        }
      >
        <div className="flex flex-col gap-1">
          {niveles.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => p.setNivelId(n.id)}
              className={`flex items-center justify-between rounded-md px-2.5 py-2 text-left text-[13px] ${n.id === nivel.id ? "bg-pn-navy text-white" : "bg-pn-calido text-pn-texto hover:bg-pn-fondo"}`}
            >
              <span className="font-medium">{n.nombre}</span>
              <span className={n.id === nivel.id ? "text-white/80" : "text-pn-sub"}>
                {n.nivelPiso >= 0 ? "+" : ""}
                {fmt(n.nivelPiso)} m
              </span>
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="col-span-2">
            <span className={etiqueta}>Nombre del nivel</span>
            <input value={nivel.nombre} onChange={(e) => aplicarNivel((n) => ({ ...n, nombre: e.target.value }))} className={campo} />
          </label>
          <label>
            <span className={etiqueta}>Nivel de piso</span>
            <Numero etiquetaAria="Nivel de piso en metros" valor={nivel.nivelPiso} onCambio={(v) => aplicarNivel((n) => ({ ...n, nivelPiso: v }))} sufijo="m" />
          </label>
          <label>
            <span className={etiqueta}>Altura</span>
            <Numero etiquetaAria="Altura del nivel en metros" valor={nivel.altura} min={1} onCambio={(v) => aplicarNivel((n) => ({ ...n, altura: v }))} sufijo="m" />
          </label>
        </div>
        {croquis.niveles.length > 1 && (
          <button type="button" onClick={borrarNivel} className="mt-2 flex items-center gap-1 text-[12px] text-pn-alerta">
            <Trash2 className="h-3.5 w-3.5" /> Borrar este nivel
          </button>
        )}
      </Apartado>
      )}

      {fuera && (
        <div className="flex gap-2 rounded-md border border-[#F3C98B] bg-[#FFF7E8] p-3 text-[13px] text-[#7A4B00]" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          El croquis de este nivel se sale del perímetro del predio. Revisa las medidas o el amarre.
        </div>
      )}

      {/* Lo seleccionado */}
      {p.seccion === "seleccion" &&
        (seleccion ? (
          <Propiedades {...p} />
        ) : (
          <Apartado>
            <p className="text-[13px] text-pn-sub">Toca un muro, un espacio, una puerta, una escalera o un símbolo del croquis para ver y cambiar sus datos aquí.</p>
          </Apartado>
        ))}

      {p.seccion === "espacios" && (
      <Apartado titulo={`Espacios de ${nivel.nombre}`}>
        {nivel.espacios.length === 0 ? (
          <p className="text-[13px] text-pn-sub">Todavía no hay espacios. Se forman solos cuando los muros cierran un recinto.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {nivel.espacios.map((e) => (
              <li key={e.id} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => p.setSeleccion({ k: "espacio", id: e.id })}
                  className={`flex min-w-0 flex-1 items-center justify-between rounded px-2 py-1.5 text-left text-[13px] ${(seleccion?.k === "espacio" && seleccion.id === e.id) || p.espaciosElegidos?.includes(e.id) ? "bg-[#DBE7FB]" : "hover:bg-pn-calido"}`}
                >
                  <span>
                    {e.nombre}
                    {e.pendiente && <span className="ml-1.5 rounded bg-[#FFF4D6] px-1.5 py-0.5 text-[11px] text-[#7A4B00]">sin nombre</span>}
                  </span>
                  <span className="tnum text-pn-sub">≈ {fmt(superficie(poligonoEspacio(nivel, e)))} m²</span>
                </button>
                <BotonBorrar
                  tamano="chico"
                  etiqueta={`Borrar ${e.nombre}`}
                  title={`Borrar ${e.nombre}: se quitan sus muros (los que comparte con otro espacio se quedan). Deshacer con Ctrl+Z`}
                  onClick={() => {
                    aplicarNivel((n) => borrarEspacio(n, e.id));
                    if (seleccion?.k === "espacio" && seleccion.id === e.id) p.setSeleccion(null);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
        {nivel.espacios.length > 0 && <p className="mt-2 border-t border-pn-borde pt-2 text-[13px] text-pn-texto">Total del nivel: ≈ {fmt(total)} m² (a ejes de muro)</p>}
      </Apartado>
      )}

      {p.seccion === "opciones" && (
      <Apartado>
        <label className="mb-2 block">
          <span className={etiqueta}>Grosor de muros nuevos</span>
          <Numero etiquetaAria="Grosor de muros nuevos en centímetros" valor={p.grosor * 100} min={1} onCambio={(v) => p.setGrosor(v / 100)} sufijo="cm" />
        </label>
        <label className="flex items-center gap-2 py-1 text-[13px]">
          <input type="checkbox" checked={p.angulos} onChange={(e) => p.setAngulos(e.target.checked)} className="h-4 w-4" />
          Ángulos de 90° y 45°
        </label>
        <label className="flex items-center gap-2 py-1 text-[13px]">
          <input type="checkbox" checked={p.conIman} onChange={(e) => p.setConIman(e.target.checked)} className="h-4 w-4" />
          Imán (esquinas, muros, cuadrícula y predio)
        </label>
        {p.setSatelite && (
          <div className="py-1">
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" checked={!!p.satelite && !!p.hayImagen} disabled={!p.hayImagen} onChange={(e) => p.setSatelite?.(e.target.checked)} className="h-4 w-4" />
              Satélite de fondo
            </label>
            {!p.hayImagen ? (
              <p className="ml-6 text-[12px] text-pn-sub">Dibuja el perímetro del predio en el mapa para ver la imagen debajo del croquis.</p>
            ) : (
              p.satelite && (
                <label className="ml-6 mt-1 flex items-center gap-2 text-[12px] text-pn-sub">
                  Intensidad
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={p.opacidadSat ?? 45}
                    onChange={(e) => p.setOpacidadSat?.(Number(e.target.value))}
                    aria-label="Intensidad de la imagen satelital"
                    className="flex-1"
                  />
                  <span className="w-9 text-right tabular-nums">{p.opacidadSat ?? 45}%</span>
                </label>
              )
            )}
          </div>
        )}
        <details className="mt-2">
          <summary className="cursor-pointer text-[13px] text-pn-texto">Amarre al predio</summary>
          <p className="my-2 text-[12px] text-pn-sub">Mueve o gira el croquis para que coincida con el perímetro del predio dibujado en el mapa (línea punteada).</p>
          <div className="grid grid-cols-3 gap-2">
            <label>
              <span className={etiqueta}>Este</span>
              <Numero etiquetaAria="Desplazamiento hacia el oriente" valor={nivel.amarre.x} onCambio={(v) => aplicarNivel((n) => ({ ...n, amarre: { ...n.amarre, x: v } }))} sufijo="m" />
            </label>
            <label>
              <span className={etiqueta}>Sur</span>
              <Numero etiquetaAria="Desplazamiento hacia el sur" valor={nivel.amarre.y} onCambio={(v) => aplicarNivel((n) => ({ ...n, amarre: { ...n.amarre, y: v } }))} sufijo="m" />
            </label>
            <label>
              <span className={etiqueta}>Giro</span>
              <Numero etiquetaAria="Giro en grados" valor={nivel.amarre.giro} onCambio={(v) => aplicarNivel((n) => ({ ...n, amarre: { ...n.amarre, giro: v } }))} sufijo="°" />
            </label>
          </div>
        </details>
        <p className="mt-3 text-[11.5px] leading-snug text-pn-sub">{LEYENDA_MEDIDAS}</p>
      </Apartado>
      )}
    </div>
  );
}

function Propiedades(p: Props) {
  const { nivel, seleccion, aplicarNivel, aplicarCroquis, croquis } = p;
  if (!seleccion) return null;
  // Borrar: un solo botón rojo con papelera en el encabezado de lo seleccionado (también Supr o Retroceso).
  const etiquetaBorrar =
    seleccion.k === "vertice" ? "Borrar los muros de esta esquina" : seleccion.k === "muro" ? "Borrar" : seleccion.k === "ruta" ? "Borrar ruta" : seleccion.k === "espacio" ? ((p.cuantosEspacios ?? 1) > 1 ? `Borrar los ${p.cuantosEspacios} espacios (quita sus muros)` : "Borrar el espacio (quita sus muros)") : "Borrar";
  const titulo = (t: string) => (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="text-[13px] font-semibold text-pn-texto">{t}</h3>
      <span className="flex items-center gap-1">
        <BotonBorrar etiqueta={etiquetaBorrar} title={`${etiquetaBorrar} (Supr) · Deshacer con Ctrl+Z`} onClick={p.borrarSeleccion} tamano="chico" />
        <BotonCerrarFicha onClick={() => p.setSeleccion(null)} />
      </span>
    </div>
  );
  const caja = (hijos: React.ReactNode) => <section className="rounded-md border-2 border-[#1D4ED8]/40 bg-white p-3" aria-label="Lo seleccionado">{hijos}</section>;

  if (seleccion.k === "muro") {
    const m = nivel.muros.find((w) => w.id === seleccion.id);
    if (!m) return null;
    const clase = claseMuro(m);
    const virtual = clase === "divisoria";
    const barandal = clase === "barandal";
    const conAberturas = nivel.aberturas.filter((ab) => ab.muro === m.id).length;
    const opcion = (activo: boolean, texto: string, alElegir: () => void) => (
      <button
        type="button"
        aria-pressed={activo}
        onClick={alElegir}
        className={`flex-1 rounded-md border px-2 py-2 text-[13px] ${activo ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto"}`}
      >
        {texto}
      </button>
    );
    return caja(
      <>
        {titulo(virtual ? "Línea divisoria" : barandal ? "Barandal" : "Muro")}
        <div className="mb-2 flex gap-1.5" role="group" aria-label="Tipo de trazo">
          {opcion(clase === "muro", "Muro", () => aplicarNivel((n) => cambiarClaseMuro(n, m.id, "muro", p.grosor)))}
          {opcion(virtual, "Divisoria", () => aplicarNivel((n) => cambiarClaseMuro(n, m.id, "divisoria")))}
          {opcion(barandal, "Barandal", () => aplicarNivel((n) => cambiarClaseMuro(n, m.id, "barandal")))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className={etiqueta}>Largo (cota)</span>
            <Numero etiquetaAria={virtual ? "Largo de la línea en metros" : barandal ? "Largo del barandal en metros" : "Largo del muro en metros"} valor={largoMuro(nivel, m)} min={0.05} onCambio={(v) => aplicarNivel((n) => fijarLargo(n, m.id, v))} sufijo="m" />
          </label>
          {clase === "muro" && (
            <label>
              <span className={etiqueta}>Grosor</span>
              <Numero etiquetaAria="Grosor del muro en centímetros" valor={m.grosor * 100} min={1} onCambio={(v) => aplicarNivel((n) => cambiarGrosor(n, m.id, v / 100))} sufijo="cm" />
            </label>
          )}
        </div>
        {barandal ? (
          <p className="mt-2 text-[12px] text-pn-sub">Baranda de balcón, mezanine o cubo de escalera. Se mueve y se alarga como un muro y divide los espacios, pero no lleva puertas ni ventanas.</p>
        ) : virtual ? (
          <p className="mt-2 text-[12px] text-pn-sub">Delimita pasillos, zonas o cajones donde no hay muro. Divide los espacios igual que un muro, pero no tiene grosor ni lleva puertas o ventanas.</p>
        ) : (
          <p className="mt-2 text-[12px] text-pn-sub">
            Al cambiar el largo se mueve la esquina y se ajustan los espacios que comparten el muro.
            {conAberturas > 0 && ` Si lo cambias a divisoria o barandal se quitan sus ${conAberturas === 1 ? "puerta o ventana" : `${conAberturas} puertas o ventanas`}.`}
          </p>
        )}
      </>,
    );
  }

  if (seleccion.k === "vertice") {
    return caja(
      <>
        {titulo("Esquina")}
        <p className="text-[13px] text-pn-sub">Arrástrala para mover los muros que llegan a ella.</p>
      </>,
    );
  }

  if (seleccion.k === "espacio") {
    const e = nivel.espacios.find((x) => x.id === seleccion.id);
    if (!e) return null;
    return caja(
      <>
        {titulo(e.pendiente ? "Espacio nuevo: ponle nombre y tipo" : "Espacio")}
        {(p.cuantosEspacios ?? 1) > 1 && (
          <p className="mb-2 rounded bg-[#DBE7FB] px-2 py-1.5 text-[12.5px] text-pn-texto">
            {p.cuantosEspacios} espacios elegidos: arrástralos juntos en el plano. Shift + clic agrega o quita uno.
          </p>
        )}
        <label className="mb-2 block">
          <span className={etiqueta}>Nombre</span>
          <input
            value={e.nombre}
            onChange={(ev) => aplicarNivel((n) => cambiarEspacio(n, e.id, { nombre: ev.target.value }))}
            className={campo}
            autoFocus={e.pendiente}
          />
        </label>
        <label className="block">
          <span className={etiqueta}>Tipo</span>
          <select value={e.tipo} onChange={(ev) => aplicarNivel((n) => cambiarEspacio(n, e.id, { tipo: ev.target.value as TipoEspacio }))} className={campo}>
            <optgroup label="Interior">
              {TIPOS_INTERIOR.map((t) => (
                <option key={t} value={t}>{TIPO_ESPACIO_ETIQUETA[t]}</option>
              ))}
            </optgroup>
            <optgroup label="Exterior (dentro del predio)">
              {TIPOS_EXTERIOR.map((t) => (
                <option key={t} value={t}>{TIPO_ESPACIO_ETIQUETA[t]}</option>
              ))}
            </optgroup>
            <option value="otro">{TIPO_ESPACIO_ETIQUETA.otro}</option>
          </select>
        </label>
        <p className="mt-2 text-[13px] text-pn-texto">Superficie: ≈ {fmt(superficie(poligonoEspacio(nivel, e)))} m²</p>
      </>,
    );
  }

  if (seleccion.k === "abertura") {
    const ab = nivel.aberturas.find((x) => x.id === seleccion.id);
    if (!ab) return null;
    const clase = claseAbertura(ab);
    const corre = clase === "corrediza" || clase === "porton_corredizo";
    const bisagra = () => aplicarNivel((n) => cambiarAbertura(n, ab.id, { bisagra: ab.bisagra === "fin" ? "inicio" : "fin" }));
    const lado = () => aplicarNivel((n) => cambiarAbertura(n, ab.id, { lado: ab.lado === -1 ? 1 : -1 }));
    return caja(
      <>
        {titulo(ETIQUETA_ABERTURA[clase])}
        <div className="mb-2 grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <span className={etiqueta}>Tipo</span>
            <MenuTipo<ClaseAbertura>
              valor={clase}
              opciones={CLASES_ABERTURA}
              etiquetas={ETIQUETA_ABERTURA}
              iconos={(v) => <IconoAbertura clase={v} />}
              aria="Tipo de abertura"
              onElegir={(v) => aplicarNivel((n) => cambiarClaseAbertura(n, ab.id, v))}
              className="w-full justify-between [&>span]:flex-1 [&>span]:text-left"
            />
          </div>
          <label className="col-span-2">
            <span className={etiqueta}>Ancho</span>
            <Numero etiquetaAria="Ancho en metros" valor={ab.ancho} min={0.3} onCambio={(v) => aplicarNivel((n) => cambiarAbertura(n, ab.id, { ancho: v }))} sufijo="m" />
          </label>
        </div>
        {clase === "barandal" && (
          <button
            type="button"
            onClick={() => aplicarNivel((n) => cambiarAbertura(cambiarAbertura(n, ab.id, { ancho: 1000 }), ab.id, { t: 0.5 }))}
            className={botonSec}
          >
            Que cubra todo el muro
          </button>
        )}
        {clase !== "ventana" && clase !== "cortina" && clase !== "barandal" && (
          <div className="flex flex-wrap gap-2">
            {clase === "abatible" && <button type="button" onClick={bisagra} className={botonSec}>Cambiar bisagra</button>}
            {corre && <button type="button" onClick={bisagra} className={botonSec}>Correr hacia el otro lado</button>}
            <button type="button" onClick={lado} className={botonSec}>
              {corre ? "Hoja del otro lado del muro" : "Abrir hacia el otro lado"}
            </button>
          </div>
        )}
        {(clase === "porton_corredizo" || clase === "porton_abatible") && (
          <p className="mt-2 text-[12px] text-pn-sub">Portón vehicular: el ancho típico va de 3 a 6 m.</p>
        )}
        <p className="mt-2 text-[12px] text-pn-sub">Arrástrala a lo largo del muro o a otro muro, con cualquier herramienta.</p>
      </>,
    );
  }

  if (seleccion.k === "escalera") {
    const s = nivel.escaleras.find((x) => x.id === seleccion.id);
    if (!s) return null;
    const cambiar = (c: Parameters<typeof cambiarEscalera>[3]) => aplicarCroquis((cc) => cambiarEscalera(cc, nivel.id, s.id, c));
    const tipo = s.tipo ?? "recta";
    const elevador = tipo === "elevador";
    const medidas = medidasEscalera(s);
    return caja(
      <>
        {titulo(ETIQUETA_ESCALERA[tipo])}
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2">
            <span className={etiqueta}>Tipo</span>
            <select value={tipo} onChange={(e) => cambiar(escaleraInicial(e.target.value as TipoEscalera))} className={campo}>
              {TIPOS_ESCALERA.map((t) => (
                <option key={t} value={t}>{ETIQUETA_ESCALERA[t]}</option>
              ))}
            </select>
          </label>
          {!elevador && (
            <label>
              <span className={etiqueta}>Sentido</span>
              <select value={s.sentido} onChange={(e) => cambiar({ sentido: e.target.value as "sube" | "baja" })} className={campo}>
                <option value="sube">Sube</option>
                <option value="baja">Baja</option>
              </select>
            </label>
          )}
          <label className={elevador ? "col-span-2" : undefined}>
            <span className={etiqueta}>{elevador ? "Comunica con" : "Llega a"}</span>
            <select value={s.nivelDestino ?? ""} onChange={(e) => cambiar({ nivelDestino: e.target.value })} className={campo}>
              <option value="">Sin elegir</option>
              {croquis.niveles.filter((n) => n.id !== nivel.id).map((n) => (
                <option key={n.id} value={n.id}>{n.nombre}</option>
              ))}
            </select>
          </label>
          {tipo === "caracol" ? (
            <label>
              <span className={etiqueta}>Diámetro</span>
              <Numero etiquetaAria="Diámetro de la escalera" valor={medidas.ancho} min={0.8} onCambio={(v) => cambiar({ diametro: v, ancho: v, largo: v })} sufijo="m" />
            </label>
          ) : (
            <>
              <label>
                <span className={etiqueta}>Ancho</span>
                <Numero etiquetaAria="Ancho" valor={s.ancho} min={0.5} onCambio={(v) => cambiar({ ancho: v })} sufijo="m" />
              </label>
              <label>
                <span className={etiqueta}>Largo</span>
                <Numero etiquetaAria="Largo" valor={s.largo} min={0.5} onCambio={(v) => cambiar({ largo: v })} sufijo="m" />
              </label>
            </>
          )}
          {tipo === "rampa" && (
            <label>
              <span className={etiqueta}>Pendiente</span>
              <Numero etiquetaAria="Pendiente de la rampa en porcentaje" valor={s.pendiente ?? 8} min={0.5} onCambio={(v) => cambiar({ pendiente: v })} sufijo="%" />
            </label>
          )}
          <label>
            <span className={etiqueta}>Giro</span>
            <Numero etiquetaAria="Giro en grados" valor={s.giro} onCambio={(v) => cambiar({ giro: v })} sufijo="°" />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => cambiar({ giro: s.giro + 90 })} className={botonSec}>
            <RotateCw className="h-4 w-4" /> Girar 90°
          </button>
          {!elevador && (
            <button type="button" onClick={() => cambiar({ giro: s.giro + 180 })} className={botonSec} title="La flecha apunta al lado contrario">
              <ArrowUpDown className="h-4 w-4" /> Invertir flecha
            </button>
          )}
          {(tipo === "l" || tipo === "u" || tipo === "caracol") && (
            <button type="button" onClick={() => cambiar({ espejo: !s.espejo })} className={botonSec} title="Gira hacia el otro lado">
              <FlipHorizontal2 className="h-4 w-4" /> Voltear
            </button>
          )}
        </div>
        {p.setGiroLibre && (
          <label className="mt-2 flex items-center gap-2 py-1 text-[13px]">
            <input type="checkbox" checked={!!p.giroLibre} onChange={(e) => p.setGiroLibre?.(e.target.checked)} className="h-4 w-4" />
            Giro libre (sin saltos de 15°)
          </label>
        )}
        <p className="mt-1 text-[12px] text-pn-sub">Arrastra el círculo azul para girarla: va de 15° en 15°; con Mayús o la casilla, libre.</p>
        {s.nivelDestino && <p className="mt-2 text-[12px] text-pn-sub">También aparece en el nivel al que llega; si la mueves o la giras aquí, cambia allá.</p>}
      </>,
    );
  }

  if (seleccion.k === "simbolo") {
    const s = nivel.simbolos.find((x) => x.id === seleccion.id);
    if (!s) return null;
    const cam = s.camara;
    const setCam = (c: Partial<NonNullable<typeof cam>>) =>
      aplicarNivel((n) => ({ ...n, simbolos: n.simbolos.map((x) => (x.id === s.id && x.camara ? { ...x, camara: { ...x.camara, ...c } } : x)) }));
    return caja(
      <>
        {titulo(SIMBOLOS[s.tipo].etiqueta)}
        {cam && (
          <div className="flex flex-col gap-2">
            <ModeloParaCono
              ficha={s.ficha}
              camara={cam}
              necesidad={necesidadCamara(
                s,
                cam,
                nivel.simbolos.filter((x) => x.id !== s.id).map((x) => ({ tipo: x.tipo, etiqueta: SIMBOLOS[x.tipo]?.etiqueta ?? "el elemento", x: x.x, y: x.y })),
                false,
              )}
              onNivel={(nv) => aplicarNivel((n) => ({ ...n, simbolos: n.simbolos.map((x) => (x.id === s.id ? { ...x, ficha: { ...x.ficha, nivel_requerido: nv } } : x)) }))}
              onElegir={(perfil, lenteMm) =>
                aplicarNivel((n) => ({ ...n, simbolos: n.simbolos.map((x) => (x.id === s.id ? usarModelo(x, perfil, lenteMm) : x)) }))
              }
            />
            <LeyendaDori ficha={s.ficha} camara={cam} />
            <details className="rounded-md border border-pn-borde px-2.5 py-2">
              <summary className="cursor-pointer text-[12.5px] text-pn-texto">
                Cono: {cam.direccion}° · abre {cam.angulo}° · {cam.alcance} m <span className="text-pn-sub">(o arrástralo en el croquis)</span>
              </summary>
              <div className="mt-2 flex flex-col gap-2">
                <label>
                  <span className={etiqueta}>Dirección: {cam.direccion}°</span>
                  <input type="range" min={0} max={359} value={cam.direccion} onChange={(e) => setCam({ direccion: Number(e.target.value) })} className="w-full" />
                </label>
                <label>
                  <span className={etiqueta}>Ángulo de visión: {cam.angulo}°{opticaCamara(s.ficha).angulo !== undefined && opticaCamara(s.ficha).angulo !== cam.angulo ? ` (el modelo abre ${opticaCamara(s.ficha).angulo}°)` : ""}</span>
                  <input type="range" min={10} max={180} value={Math.min(180, cam.angulo)} onChange={(e) => setCam({ angulo: Number(e.target.value) })} className="w-full" />
                </label>
                <label>
                  <span className={etiqueta}>Alcance: {cam.alcance} m</span>
                  <input type="range" min={1} max={60} step={0.5} value={cam.alcance} onChange={(e) => setCam({ alcance: Number(e.target.value) })} className="w-full" />
                </label>
              </div>
            </details>
          </div>
        )}
        <div className="mt-2">
          <FichaElemento
            tipo={s.tipo}
            datos={s}
            onHallazgo={p.onHallazgo ? () => p.onHallazgo!(s.id) : undefined}
            cambiar={(c) =>
              aplicarNivel((n) => ({
                ...n,
                simbolos: n.simbolos.map((x) => {
                  if (x.id !== s.id) return x;
                  // Perfil y óptica: ajustan la apertura y el alcance del cono (ojo de pez = 360°).
                  return aplicarFichaCamara(x, c);
                }),
              }))
            }
          />
        </div>
      </>,
    );
  }

  if (seleccion.k === "ruta") {
    return caja(
      <>
        {titulo("Ruta de evacuación")}
        <p className="text-[13px] text-pn-sub">La flecha indica el sentido hacia la salida.</p>
      </>,
    );
  }
  return null;
}
