// Panel del exterior: datos del inmueble, ubicación (F-01), predio (F-02), colindancias (F-03)
// y elementos (F-05 a F-07).

import { useState } from "react";
import { Ruler, Crosshair, Loader2, LocateFixed, MapPin, Pencil, Route, Search, Trash2, Footprints, ZoomIn } from "lucide-react";
import {
  aLocal, area, fmtM, fmtM2, lados, largoLinea, leerCoordenadas, perimetro, LEYENDA_MEDIDAS,
  type LngLat,
} from "@/lib/plano/geo";
import { CARA_ETIQUETA, carasColindancias, etiquetaLadosLista, type Cara,
  ESTADO_INFO, ESTADOS, METODO_ETIQUETA, TIPO_COLINDANCIA_ETIQUETA, TIPOS_COLINDANCIA,
  type EstadoProyecto, type Inmueble, type MetodoMedicion, type TipoColindancia,
} from "@/lib/plano/inmuebles";
import { avisosElemento, CONDICION_INFO, SIMBOLOS, SITUACION_ETIQUETA, type DatosCamara, type SimboloPersonal, type TipoSimbolo } from "@/lib/plano/simbolos";
import { Glifo, SelectorSimbolos } from "./SelectorSimbolos";
import { PanelHallazgos } from "./PanelHallazgos";
import { Apartado } from "./SeccionPlegable";
import { BotonBorrar, BotonCerrarFicha } from "./BotonesPanel";
import { nuevoId } from "@/lib/plano/croquis";
import { aplicarFichaCamara, necesidadCamara, opticaCamara, usarModelo } from "@/lib/plano/camaraOptica";
import { LeyendaDori } from "./LeyendaDori";
import { ModeloParaCono } from "./ModeloParaCono";

export type VerSituacion = "todo" | "diagnostico" | "propuesta";
export type { SeccionExterior } from "./secciones";
import type { HerramientaMapa } from "./MapaInmuebles";
import { FichaElemento } from "./FichaElemento";
import type { SeccionExterior } from "./secciones";
import { nombreProyecto, type ProyectoPlano } from "@/lib/plano/nube";

const campo = "w-full rounded-md border border-pn-borde bg-white px-2.5 py-2 text-[14px] text-pn-texto";
const etiqueta = "mb-1 block text-[12px] font-medium text-pn-sub";
const botonSec = "flex items-center justify-center gap-1.5 rounded-md border border-pn-borde bg-white px-3 py-2.5 text-[13px] font-medium text-pn-texto hover:bg-pn-calido disabled:opacity-50";
const botonPri = "flex items-center justify-center gap-1.5 rounded-md bg-pn-navy px-3 py-2.5 text-[13px] font-medium text-white disabled:opacity-50";

interface ResultadoBusqueda {
  nombre: string;
  p: LngLat;
}

async function buscarDireccion(q: string): Promise<ResultadoBusqueda[]> {
  // Nominatim (OpenStreetMap): búsqueda puntual al pulsar "Buscar", no mientras se escribe.
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=mx&accept-language=es&q=${encodeURIComponent(q)}`;
  const r = await fetch(url, { headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error("La búsqueda no respondió.");
  const j = (await r.json()) as { display_name: string; lon: string; lat: string }[];
  return j.map((x) => ({ nombre: x.display_name, p: [Number(x.lon), Number(x.lat)] }));
}

export interface Cliente {
  id: string;
  name: string;
}

interface Props {
  inm: Inmueble;
  seccion: SeccionExterior;
  /** Proyectos del panel (null mientras cargan). */
  proyectos: ProyectoPlano[] | null;
  cambiar: (f: (i: Inmueble) => Inmueble) => void;
  borrar: () => void;
  clientes: Cliente[] | null;
  herramienta: HerramientaMapa;
  setHerramienta: (h: HerramientaMapa) => void;
  elementoSel: string | null;
  setElementoSel: (id: string | null) => void;
  /** Borra un elemento (con aviso para deshacer). */
  borrarElemento: (id: string) => void;
  ladoSel: number | null;
  setLadoSel: (i: number | null) => void;
  ubicarConGps: () => void;
  gpsBuscando: boolean;
  gpsError: string | null;
  volarA: (p: LngLat, zoom?: number) => void;
  verSituacion: VerSituacion;
  setVerSituacion: (v: VerSituacion) => void;
  crearPersonal: (p: Omit<SimboloPersonal, "id">) => void;
  editarPersonal?: (id: string, cambios: Partial<Omit<SimboloPersonal, "id">>) => void;
  personales?: SimboloPersonal[];
  hallazgoSel: string | null;
  setHallazgoSel: (id: string | null) => void;
}

export function PanelExterior(p: Props) {
  const { inm, cambiar, herramienta, setHerramienta } = p;
  const [q, setQ] = useState("");
  const [resultados, setResultados] = useState<ResultadoBusqueda[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);

  const anillo: LngLat[] = inm.perimetro.map((v) => [v.lng, v.lat]);
  const tienePredio = anillo.length >= 3;
  const ls = tienePredio ? lados(anillo) : [];
  const gpsVs = inm.perimetro.filter((v) => v.origen === "gps" && v.precision !== undefined);
  const precisionMedia = gpsVs.length ? gpsVs.reduce((s, v) => s + (v.precision ?? 0), 0) / gpsVs.length : null;
  const elSel = inm.elementos.find((e) => e.id === p.elementoSel) ?? null;
  const hoy = new Date();

  const fijarUbicacion = (pt: LngLat) => {
    cambiar((i) => ({ ...i, ubicacion: { lng: pt[0], lat: pt[1], fecha: new Date().toISOString() } }));
    p.volarA(pt, 18);
  };

  const buscar = async () => {
    const texto = q.trim();
    if (!texto) return;
    setErrorBusqueda(null);
    const coords = leerCoordenadas(texto);
    if (coords) {
      fijarUbicacion(coords);
      setResultados(null);
      return;
    }
    setBuscando(true);
    try {
      const r = await buscarDireccion(texto);
      setResultados(r);
      if (!r.length) setErrorBusqueda("No se encontró esa dirección. Prueba con calle, colonia y municipio, o pega coordenadas.");
    } catch {
      setErrorBusqueda("No se pudo buscar. Revisa la conexión o pega las coordenadas.");
    } finally {
      setBuscando(false);
    }
  };

  // Colindancias por cara (norte, sur, oriente, poniente): una sola captura por cara.
  const caras = carasColindancias(ls, inm.colindancias, inm.colindanciasCara);
  const setCara = (cara: Cara, cambio: { tipo?: TipoColindancia; descripcion?: string }) =>
    cambiar((x) => {
      // La primera vez parte de lo que ya se veía (lo que tenían sus lados), para no perderlo.
      const actual = carasColindancias(ls, x.colindancias, x.colindanciasCara).find((c) => c.cara === cara)?.colindancia ?? {};
      return { ...x, colindanciasCara: { ...x.colindanciasCara, [cara]: { ...actual, ...cambio } } };
    });

  const setCamara = (c: Partial<DatosCamara>) =>
    elSel && cambiar((x) => ({ ...x, elementos: x.elementos.map((e) => (e.id === elSel.id && e.camara ? { ...e, camara: { ...e.camara, ...c } } : e)) }));

  return (
    <div className="flex flex-col gap-3">
      {p.seccion === "datos" && (
      <Apartado>
        <label className="mb-2 block">
          <span className={etiqueta}>Nombre del inmueble</span>
          <input value={inm.nombre} onChange={(e) => cambiar((x) => ({ ...x, nombre: e.target.value }))} className={campo} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className={etiqueta}>Municipio</span>
            <input value={inm.municipio} onChange={(e) => cambiar((x) => ({ ...x, municipio: e.target.value }))} className={campo} />
          </label>
          <label>
            <span className={etiqueta}>Estado del proyecto</span>
            <select value={inm.estado} onChange={(e) => cambiar((x) => ({ ...x, estado: e.target.value as EstadoProyecto }))} className={campo}>
              {ESTADOS.map((s) => (
                <option key={s} value={s}>{ESTADO_INFO[s].etiqueta}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="mt-2 block">
          <span className={etiqueta}>Proyecto</span>
          <select
            value={inm.proyectoId ?? ""}
            onChange={(e) => {
              const pr = p.proyectos?.find((x) => x.id === e.target.value);
              cambiar((x) => ({
                ...x,
                proyectoId: pr?.id,
                proyectoNombre: pr ? nombreProyecto(pr) : undefined,
                ...(pr ? { clienteId: pr.client_id, clienteNombre: p.clientes?.find((c) => c.id === pr.client_id)?.name ?? x.clienteNombre } : {}),
              }));
            }}
            className={campo}
          >
            <option value="">Sin proyecto (solo en este equipo)</option>
            {inm.proyectoId && !p.proyectos?.some((x) => x.id === inm.proyectoId) && <option value={inm.proyectoId}>{inm.proyectoNombre ?? "Proyecto"}</option>}
            {(p.proyectos ?? []).map((x) => (
              <option key={x.id} value={x.id}>{nombreProyecto(x)}</option>
            ))}
          </select>
          <span className="mt-1 block text-[11.5px] text-pn-sub">
            {p.proyectos === null ? "Cargando proyectos…" : "Un proyecto puede tener varios inmuebles: elige el mismo en cada uno."}
          </span>
        </label>
        <label className="mt-2 block">
          <span className={etiqueta}>Cliente{inm.proyectoId ? " (el del proyecto)" : ""}</span>
          {p.clientes && p.clientes.length > 0 && !inm.proyectoId ? (
            <select
              value={inm.clienteId ?? ""}
              onChange={(e) => {
                const c = p.clientes!.find((x) => x.id === e.target.value);
                cambiar((x) => ({ ...x, clienteId: c?.id, clienteNombre: c?.name }));
              }}
              className={campo}
            >
              <option value="">Sin cliente</option>
              {p.clientes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          ) : (
            <p className="rounded-md bg-pn-calido px-2.5 py-2 text-[13px] text-pn-sub">
              {inm.clienteNombre ?? "Sin cliente"}{inm.proyectoId ? "" : p.clientes === null ? ". Cargando clientes…" : ". No hay clientes disponibles para tu rol."}
            </p>
          )}
        </label>
        <button type="button" onClick={p.borrar} className="mt-3 text-[12px] text-pn-alerta underline-offset-2 hover:underline">
          Borrar este inmueble
        </button>
      </Apartado>
      )}

      {p.seccion === "ubicacion" && (
      <Apartado>
        {inm.ubicacion ? (
          <p className="mb-2 text-[13px] text-pn-texto">
            {inm.ubicacion.lat.toFixed(6)}, {inm.ubicacion.lng.toFixed(6)}
            {inm.ubicacion.precision !== undefined && <span className="text-pn-sub"> · precisión GPS ± {Math.round(inm.ubicacion.precision)} m</span>}
          </p>
        ) : (
          <p className="mb-2 text-[13px] text-pn-sub">Sin ubicación.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={p.ubicarConGps} disabled={p.gpsBuscando} className={botonSec}>
            {p.gpsBuscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />} Usar mi GPS
          </button>
          <button type="button" onClick={() => setHerramienta(herramienta === "ubicar" ? "navegar" : "ubicar")} className={herramienta === "ubicar" ? botonPri : botonSec}>
            <MapPin className="h-4 w-4" /> Tocar en el mapa
          </button>
        </div>
        {p.gpsError && <p className="mt-2 text-[12px] text-pn-alerta">{p.gpsError}</p>}
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void buscar();
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Dirección o coordenadas pegadas" aria-label="Buscar dirección o pegar coordenadas" className={campo} />
          <button type="submit" className={botonSec} aria-label="Buscar" disabled={buscando}>
            {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          </button>
        </form>
        {errorBusqueda && <p className="mt-1.5 text-[12px] text-pn-alerta">{errorBusqueda}</p>}
        {resultados && resultados.length > 0 && (
          <ul className="mt-1.5 flex flex-col gap-1">
            {resultados.map((r) => (
              <li key={`${r.p[0]},${r.p[1]}`}>
                <button
                  type="button"
                  onClick={() => {
                    fijarUbicacion(r.p);
                    setResultados(null);
                  }}
                  className="w-full rounded px-2 py-1.5 text-left text-[12.5px] text-pn-texto hover:bg-pn-calido"
                >
                  {r.nombre}
                </button>
              </li>
            ))}
            <li className="px-2 text-[11px] text-pn-sub">Búsqueda: © colaboradores de OpenStreetMap (Nominatim)</li>
          </ul>
        )}
      </Apartado>
      )}

      {p.seccion === "predio" && (
      <Apartado>
        <label className="mb-2 block">
          <span className={etiqueta}>Origen de las medidas</span>
          <select value={inm.metodo} onChange={(e) => cambiar((x) => ({ ...x, metodo: e.target.value as MetodoMedicion }))} className={campo}>
            {(Object.keys(METODO_ETIQUETA) as MetodoMedicion[]).map((m) => (
              <option key={m} value={m}>{METODO_ETIQUETA[m]}</option>
            ))}
          </select>
        </label>
        {inm.metodo === "plano_cliente" && (
          <p className="mb-2 rounded-md bg-pn-calido px-2.5 py-2 text-[12px] text-pn-sub">
            Coloca los vértices según las medidas del plano del cliente (o usa “Por medidas”).
          </p>
        )}
        {tienePredio && (
          <dl className="mb-2 grid grid-cols-2 gap-x-3 gap-y-1 rounded-md bg-pn-calido px-3 py-2 text-[13px]">
            <dt className="text-pn-sub">Superficie</dt>
            <dd className="tnum font-semibold text-pn-texto">{fmtM2(area(anillo))}</dd>
            <dt className="text-pn-sub">Perímetro</dt>
            <dd className="tnum font-semibold text-pn-texto">{fmtM(perimetro(anillo))}</dd>
            <dt className="text-pn-sub">Vértices</dt>
            <dd className="tnum text-pn-texto">{anillo.length}</dd>
            {precisionMedia !== null && (
              <>
                <dt className="text-pn-sub">Precisión GPS</dt>
                <dd className="tnum text-pn-texto">± {Math.round(precisionMedia)} m en promedio</dd>
              </>
            )}
          </dl>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setHerramienta("recorrido")} className={herramienta === "recorrido" ? botonPri : botonSec}>
            <Footprints className="h-4 w-4" /> Recorrido GPS
          </button>
          <button type="button" onClick={() => setHerramienta(herramienta === "vertices" ? "navegar" : "vertices")} className={herramienta === "vertices" ? botonPri : botonSec}>
            <Crosshair className="h-4 w-4" /> Vértices a mano
          </button>
          <button type="button" onClick={() => setHerramienta(herramienta === "medidas" ? "navegar" : "medidas")} className={herramienta === "medidas" ? botonPri : botonSec}>
            <Ruler className="h-4 w-4" /> Por medidas
          </button>
          {tienePredio && (
            <button type="button" onClick={() => setHerramienta(herramienta === "editar" ? "navegar" : "editar")} className={herramienta === "editar" ? botonPri : botonSec}>
              <Pencil className="h-4 w-4" /> {herramienta === "editar" ? "Listo" : "Mover vértices"}
            </button>
          )}
          {tienePredio && (
            <button
              type="button"
              onClick={() => window.confirm("¿Borrar el perímetro del predio y sus colindancias?") && cambiar((x) => ({ ...x, perimetro: [], colindancias: [], colindanciasCara: undefined }))}
              className={`${botonSec} text-pn-alerta`}
            >
              <Trash2 className="h-4 w-4" /> Borrar predio
            </button>
          )}
        </div>
        <p className="mt-3 text-[11.5px] leading-snug text-pn-sub">
          {LEYENDA_MEDIDAS} Cartografía base: © colaboradores de OpenStreetMap.
        </p>
      </Apartado>
      )}

      {p.seccion === "colindancias" && !tienePredio && (
        <Apartado>
          <p className="text-[13px] text-pn-sub">Primero delimita el predio (pestaña Predio): las colindancias salen de sus lados.</p>
        </Apartado>
      )}
      {p.seccion === "colindancias" && tienePredio && (
        <Apartado>
          <p className="mb-2 text-[12px] text-pn-sub">
            Una colindancia por cara del predio, como en las escrituras: cada lado va a la cara hacia la que apunta según la rosa de los vientos, aunque el predio tenga cortes o quiebres. Escribe qué hay enseguida; si son varias cosas, ponlas juntas (ej. "Calle Morelos y predio de la familia Ruiz").
          </p>
          <div className="flex flex-col gap-2">
            {caras.map((c) => {
              const col = c.colindancia;
              const abierto = p.ladoSel !== null && c.indices.includes(p.ladoSel);
              return (
                <div key={c.cara} className={`rounded-md border ${abierto ? "border-[#F59E0B]" : "border-pn-borde"}`}>
                  <button
                    type="button"
                    onClick={() => p.setLadoSel(abierto ? null : c.indices[0])}
                    className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-[13px]"
                    aria-expanded={abierto}
                  >
                    <span className="shrink-0">
                      <span className="font-medium text-pn-texto">{CARA_ETIQUETA[c.cara]}</span>
                      <span className="ml-1.5 text-[11.5px] text-pn-sub">
                        {etiquetaLadosLista(c.indices)} · {fmtM(c.largo)}
                      </span>
                    </span>
                    <span className="text-pn-sub">
                      <span className="line-clamp-1 max-w-[10rem] text-right">{col.descripcion?.trim() || (col.tipo ? TIPO_COLINDANCIA_ETIQUETA[col.tipo] : "por precisar")}</span>
                    </span>
                  </button>
                  {abierto && (
                    <div className="grid grid-cols-2 gap-2 border-t border-pn-borde p-2.5">
                      <label className="col-span-2">
                        <span className={etiqueta}>Tipo</span>
                        <select value={col.tipo ?? ""} onChange={(e) => setCara(c.cara, { tipo: (e.target.value || undefined) as TipoColindancia | undefined })} className={campo}>
                          <option value="">Elegir…</option>
                          {TIPOS_COLINDANCIA.map((t) => (
                            <option key={t} value={t}>{TIPO_COLINDANCIA_ETIQUETA[t]}</option>
                          ))}
                        </select>
                      </label>
                      <label className="col-span-2">
                        <span className={etiqueta}>Colinda con (lo que está enseguida)</span>
                        <textarea rows={2} value={col.descripcion ?? ""} onChange={(e) => setCara(c.cara, { descripcion: e.target.value })} placeholder="Ej. Calle Morelos y predio de la familia Ruiz" className={campo} />
                      </label>
                      <p className="col-span-2 text-[11.5px] text-pn-sub">
                        Vale para {c.indices.length === 1 ? "el lado" : "los lados"} {etiquetaLadosLista(c.indices)} del mapa.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Apartado>
      )}

      {p.seccion === "elementos" && (
      <Apartado>
        {/* El elemento elegido va primero: así no hay que bajar hasta el final del catálogo. */}
        {elSel && (
          <div className="mb-3 rounded-md border-2 border-[#1D4ED8]/40 p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-pn-texto">
                {SIMBOLOS[elSel.tipo].etiqueta}
                {SIMBOLOS[elSel.tipo].sensible && <span className="ml-1.5 rounded bg-[#FDECEA] px-1.5 py-0.5 text-[11px] text-pn-alerta">sensible</span>}
              </span>
              <span className="flex items-center gap-1">
                <button type="button" onClick={() => p.volarA([elSel.lng, elSel.lat], 20.5)} className="flex items-center gap-1 rounded px-1.5 py-1 text-[12px] text-pn-navy hover:bg-pn-calido" aria-label="Acercar al elemento">
                  <ZoomIn className="h-3.5 w-3.5" /> Acercar
                </button>
                <BotonBorrar etiqueta="Borrar elemento" title="Borrar (Supr) · Deshacer con Ctrl+Z" onClick={() => p.borrarElemento(elSel.id)} tamano="chico" />
                <BotonCerrarFicha onClick={() => p.setElementoSel(null)} />
              </span>
            </div>
            {elSel.camara && (
              <div className="flex flex-col gap-2">
                <ModeloParaCono
                  ficha={elSel.ficha}
                  camara={elSel.camara}
                  necesidad={necesidadCamara(
                    { x: 0, y: 0 },
                    elSel.camara,
                    inm.elementos.filter((e) => e.id !== elSel.id).map((e) => ({ tipo: e.tipo, etiqueta: SIMBOLOS[e.tipo]?.etiqueta ?? "el elemento", ...aLocal([elSel.lng, elSel.lat], [e.lng, e.lat]) })),
                    true,
                  )}
                  onNivel={(nivel) => cambiar((x) => ({ ...x, elementos: x.elementos.map((el) => (el.id === elSel.id ? { ...el, ficha: { ...el.ficha, nivel_requerido: nivel } } : el)) }))}
                  onElegir={(perfil, lenteMm) =>
                    cambiar((x) => ({ ...x, elementos: x.elementos.map((el) => (el.id === elSel.id ? usarModelo(el, perfil, lenteMm) : el)) }))
                  }
                />
                <LeyendaDori ficha={elSel.ficha} camara={elSel.camara} />
                <details className="rounded-md border border-pn-borde px-2.5 py-2">
                  <summary className="cursor-pointer text-[12.5px] text-pn-texto">
                    Cono: {elSel.camara.direccion}° · abre {elSel.camara.angulo}° · {elSel.camara.alcance} m <span className="text-pn-sub">(o arrástralo en el mapa)</span>
                  </summary>
                  <div className="mt-2 flex flex-col gap-2">
                    <label>
                      <span className={etiqueta}>Dirección: {elSel.camara.direccion}°</span>
                      <input type="range" min={0} max={359} value={elSel.camara.direccion} onChange={(e) => setCamara({ direccion: Number(e.target.value) })} className="w-full" />
                    </label>
                    <label>
                      <span className={etiqueta}>Ángulo de visión: {elSel.camara.angulo}°{opticaCamara(elSel.ficha).angulo !== undefined && opticaCamara(elSel.ficha).angulo !== elSel.camara.angulo ? ` (el modelo abre ${opticaCamara(elSel.ficha).angulo}°)` : ""}</span>
                      <input type="range" min={10} max={360} value={elSel.camara.angulo} onChange={(e) => setCamara({ angulo: Number(e.target.value) })} className="w-full" />
                    </label>
                    <label>
                      <span className={etiqueta}>Alcance: {elSel.camara.alcance} m</span>
                      <input type="range" min={2} max={80} step={0.5} value={elSel.camara.alcance} onChange={(e) => setCamara({ alcance: Number(e.target.value) })} className="w-full" />
                    </label>
                  </div>
                </details>
              </div>
            )}
            <div className="mt-2">
              <FichaElemento
                tipo={elSel.tipo}
                datos={elSel}
                onHallazgo={() => {
                  const id = nuevoId("h");
                  cambiar((x) => ({
                    ...x,
                    hallazgos: [...(x.hallazgos ?? []), { id, titulo: "", fecha: new Date().toISOString(), elementoId: elSel.id, lng: elSel.lng, lat: elSel.lat, fotos: [], estado: "propuesta" }],
                  }));
                  p.setHallazgoSel(id);
                }}
                cambiar={(c) =>
                  cambiar((x) => ({
                    ...x,
                    elementos: x.elementos.map((el) => {
                      if (el.id !== elSel.id) return el;
                      // Perfil y óptica: ajustan la apertura y el alcance del cono (ojo de pez = 360°).
                      return aplicarFichaCamara(el, c);
                    }),
                  }))
                }
              />
            </div>
          </div>
        )}

        <label className="mb-2 block">
          <span className={etiqueta}>Ver en el mapa</span>
          <select value={p.verSituacion} onChange={(e) => p.setVerSituacion(e.target.value as VerSituacion)} className={campo}>
            <option value="todo">Todo</option>
            <option value="diagnostico">Diagnóstico: lo que existe</option>
            <option value="propuesta">Propuesta: lo que se recomienda</option>
          </select>
        </label>
        <SelectorSimbolos
          activo={herramienta.startsWith("simbolo:") ? (herramienta.slice(8) as TipoSimbolo) : null}
          elegir={(t) => {
            const h = `simbolo:${t}` as HerramientaMapa;
            setHerramienta(herramienta === h ? "navegar" : h);
          }}
          crear={p.crearPersonal}
          editar={p.editarPersonal}
          personales={p.personales}
        />
        <button type="button" onClick={() => setHerramienta(herramienta === "ruta" ? "navegar" : "ruta")} className={`${herramienta === "ruta" ? botonPri : botonSec} mt-2 w-full`}>
          <Route className="h-4 w-4" /> Ruta de evacuación
        </button>

        {(inm.elementos.length > 0 || inm.rutas.length > 0) && (
          <ul className="mt-3 flex flex-col gap-0.5 border-t border-pn-borde pt-2">
            {inm.elementos.map((e, i) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => {
                    p.setElementoSel(e.id);
                    p.volarA([e.lng, e.lat], 20.5);
                  }}
                  className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] ${e.id === p.elementoSel ? "bg-[#DBE7FB]" : "hover:bg-pn-calido"}`}
                >
                  <Glifo tipo={e.tipo} />
                  {SIMBOLOS[e.tipo].etiqueta} {i + 1}
                  {e.situacion && <span className="shrink-0 rounded bg-pn-calido px-1.5 py-0.5 text-[11px] text-pn-texto">{SITUACION_ETIQUETA[e.situacion]}</span>}
                  {e.condicion && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: CONDICION_INFO[e.condicion].color }} title={CONDICION_INFO[e.condicion].etiqueta} />}
                  {avisosElemento(e.tipo, e, hoy).length > 0 && <span className="shrink-0 rounded bg-[#FDECEA] px-1.5 py-0.5 text-[11px] text-pn-alerta">{avisosElemento(e.tipo, e, hoy)[0]}</span>}
                  {e.nota && <span className="truncate text-pn-sub">· {e.nota}</span>}
                </button>
              </li>
            ))}
            {inm.rutas.map((r, i) => (
              <li key={r.id} className="flex items-center justify-between rounded px-2 py-1.5 text-[13px]">
                <span className="flex items-center gap-2">
                  <span className="h-1 w-5 rounded bg-[#1B7F3B]" /> Ruta de evacuación {i + 1} · {fmtM(largoLinea(r.coords))}
                </span>
                <button type="button" onClick={() => cambiar((x) => ({ ...x, rutas: x.rutas.filter((y) => y.id !== r.id) }))} aria-label={`Borrar ruta ${i + 1}`} className="text-pn-alerta">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Apartado>
      )}

      {p.seccion === "hallazgos" && (
      <PanelHallazgos
        inm={inm}
        cambiar={cambiar}
        sel={p.hallazgoSel}
        setSel={p.setHallazgoSel}
        marcando={herramienta === "hallazgo"}
        setMarcando={(v) => setHerramienta(v ? "hallazgo" : "navegar")}
        volarA={p.volarA}
      />
      )}
    </div>
  );
}
