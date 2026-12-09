// Editor del croquis interior por niveles (Documento 04 §5.2).
// Dibujo en SVG con coordenadas en metros; funciona con ratón y con el dedo.

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Layers, AppWindow, ChevronDown, DoorOpen, Fence, Maximize, Moon, MousePointer2, PenLine, Plus, Redo2, Route, Sun, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { MenuTipo } from "./MenuTipo";
import { IconoAbertura } from "./IconoAbertura";
import type { ModoVision } from "@/lib/plano/camaraOptica";
import { useHistorial } from "@/hooks/useHistorial";
import { toast } from "sonner";
import { BotonEliminar } from "./BotonEliminar";
import {
  EPS, ETIQUETA_ABERTURA, ETIQUETA_ESCALERA, claseAbertura, claseMuro, GROSOR_INICIAL, SUBTIPOS_PUERTA, TIPOS_ESCALERA, agregarAbertura, agregarEscalera,
  agregarMuro, anguloHacia, asentar, dentro, poligonoEspacio, borrarAbertura, borrarEspacio, borrarEscalera, borrarMuro, cambiarEscalera, deslizarAbertura, dist,
  escaleraInicial, giroConPaso, iman, proyectar, moverVerticesLibre, muroCercano, nuevoId, predioACroquis,
  type Croquis, type Nivel, type P, type ResultadoIman, type SubtipoPuerta, type TipoEscalera,
} from "@/lib/plano/croquis";
import { CAMARA_INICIAL, defSimbolo, SIMBOLOS, type SimboloPersonal, type TipoSimbolo } from "@/lib/plano/simbolos";
import { Glifo, SelectorSimbolos } from "./SelectorSimbolos";
import { CroquisDibujo, type Seleccion } from "./CroquisDibujo";
import { CroquisPanel } from "./CroquisPanel";
import { usePreferencia } from "@/hooks/usePreferencia";
import { useBarraDesplazable } from "@/hooks/useBarraDesplazable";
import { FilaPestanas, RielPestanas } from "./RielPestanas";
import { SECCIONES_CROQUIS, type SeccionCroquis } from "./secciones";
import { ATRIBUCION_ESRI, teselasLocales } from "@/lib/plano/satelite";
import type { LngLat } from "@/lib/plano/geo";

export type HerramientaCroquis = "seleccionar" | "muro" | "divisoria" | "puerta" | "ventana" | "barandal" | "escalera" | "ruta" | `simbolo:${TipoSimbolo}`;

interface Vista {
  x: number;
  y: number;
  w: number;
}

type Arrastre =
  /** Desplazar la vista. Si empezó sobre un muro o un espacio, un toque sin arrastre lo elige. */
  | { k: "pan"; cx: number; cy: number; vista: Vista; movio: boolean; elegir?: { k: "muro" | "espacio"; id: string } }
  | { k: "vertice"; id: string; movio: boolean }
  /** Muro: se mueve de lado a lado con sus puertas y ventanas y con los símbolos pegados a él (a menos de 60 cm). */
  | { k: "muro"; id: string; inicio: P; orig: Record<string, P>; normal: P; simbolos: Record<string, P>; movio: boolean }
  /**
   * Puertas, ventanas, escaleras y símbolos se arrastran con cualquier herramienta. Si solo se
   * tocan (sin arrastrar) y la herramienta dibuja (muro, línea divisoria, ruta), el toque coloca
   * un punto como si se hubiera tocado el fondo.
   */
  | { k: "abertura"; id: string; cx: number; cy: number; movio: boolean; coloca: boolean; yaElegido?: boolean }
  | { k: "escalera" | "simbolo"; id: string; dx: number; dy: number; cx: number; cy: number; movio: boolean; coloca: boolean; yaElegido?: boolean }
  | { k: "giro"; id: string; movio: boolean }
  /** Uno o varios espacios completos: se mueven sus esquinas y lo que tienen adentro (símbolos y escaleras). */
  | { k: "espacios"; inicio: P; vertices: Record<string, P>; simbolos: Record<string, P>; escaleras: Record<string, P>; cx: number; cy: number; movio: boolean; tocado: string; shift: boolean }
  | { k: "camara-punta"; id: string; movio: boolean }
  | { k: "colocar"; cx: number; cy: number; movio: boolean; vista: Vista }
  /**
   * Muro o esquina tocados con otra herramienta: si se arrastra, se mueve (y queda elegido); si
   * se mantiene presionado, solo se elige; si solo se toca, la herramienta hace lo suyo.
   */
  | { k: "tocado"; obj: "vertice" | "muro"; id: string; cx: number; cy: number; inicio: P; movio: boolean; mantenido: boolean; vista: Vista };

const AYUDA: Record<string, string> = {
  seleccionar: "Toca un muro, espacio, puerta o símbolo para editarlo. Arrastrar con un clic desplaza la vista. Para mover un muro o un espacio completo, dale doble clic (o mantenlo presionado) y arrástralo; con Shift eliges varios espacios y los mueves juntos.",
  muro: "Toca para empezar y otra vez en cada esquina. Puedes escribir el largo y pulsar Enter. Al tocar una esquina existente el tramo termina. Doble toque o Esc para terminar.",
  divisoria: "Delimita pasillos, zonas o cajones de estacionamiento donde no hay muro. Se traza igual que un muro: toca en cada esquina. Divide los espacios, pero no lleva puertas ni ventanas.",
  puerta: "Elige el tipo de puerta en el botón con flecha y toca un muro para ponerla. Toca una puerta o ventana existente para editarla, o arrástrala a lo largo de su muro.",
  ventana: "Toca un muro para poner una ventana. Toca una puerta o ventana existente para editarla, o arrástrala a lo largo de su muro.",
  barandal: "Traza el barandal igual que un muro: toca en cada esquina (balcón, mezanine, cubo de escalera). Puedes escribir el largo y pulsar Enter. Doble toque o Esc para terminar.",
  escalera: "Elige el tipo en el botón con flecha y toca dónde va. Después gírala con el círculo azul y elige a qué nivel llega.",
  ruta: "Toca cada punto de la ruta de evacuación, en orden hacia la salida. Doble toque o “Terminar ruta” para cerrar.",
};

const dibujaTramos = (h: HerramientaCroquis) => h === "muro" || h === "divisoria" || h === "barandal";

const ESPERA_ARRASTRE = 6; // píxeles
const ESPERA_MANTENER = 450; // ms: mantener presionado un muro o esquina lo elige sin cambiar de herramienta
/** Con cualquier herramienta, arrastrar un muro o una esquina lo mueve y mantenerlo presionado lo elige. */
const AYUDA_COMUN = " Con cualquier herramienta: arrastra una esquina, puerta o símbolo para moverlo; un muro se mueve después de mantenerlo presionado. Supr borra lo elegido.";
/** Dos toques sobre el mismo muro o espacio en menos de este tiempo son un doble clic. */
const DOBLE_TOQUE = 400; // ms

interface PropsEditor {
  croquis: Croquis;
  onChange: (c: Croquis) => void;
  predio?: P[];
  /** Esquina noroeste del predio (origen del marco del croquis), para poner el satélite debajo. */
  origenGeo?: LngLat;
  /** Crear un elemento propio del catálogo. */
  crearPersonal?: (p: Omit<SimboloPersonal, "id">) => void;
  editarPersonal?: (id: string, cambios: Partial<Omit<SimboloPersonal, "id">>) => void;
  personales?: SimboloPersonal[];
  /** Marcar un hallazgo ligado a un elemento del croquis. */
  onHallazgo?: (simboloId: string) => void;
}

export function CroquisEditor({ croquis, onChange, predio, origenGeo, crearPersonal, editarPersonal, personales, onHallazgo }: PropsEditor) {
  const [verLateral, setVerLateral] = usePreferencia("inmuebles.lateral", true);
  const [seccion, setSeccion] = usePreferencia<SeccionCroquis>("croquis.pestana", "niveles");
  const abrirSeccion = useCallback((s: SeccionCroquis) => {
    setSeccion(s);
    setVerLateral(true);
  }, [setSeccion, setVerLateral]);
  const [catalogoAbierto, setCatalogoAbierto] = useState(false);
  const barra = useBarraDesplazable<HTMLDivElement>();
  const hist = useHistorial(croquis, onChange);
  const c = hist.valor;
  const [nivelId, setNivelId] = useState(c.niveles[0]?.id ?? "");
  const nivel = c.niveles.find((n) => n.id === nivelId) ?? c.niveles[0];
  const [herramienta, setHerramienta] = useState<HerramientaCroquis>("seleccionar");
  const [clasePuerta, setClasePuerta] = useState<SubtipoPuerta>("abatible");
  const [tipoEscalera, setTipoEscalera] = useState<TipoEscalera>("recta");
  const [giroLibre, setGiroLibre] = useState(false);
  const [seleccion, setSeleccionUno] = useState<Seleccion>(null);
  /** Espacios elegidos juntos con Shift (incluye el de `seleccion` si es un espacio). */
  const [variosEspacios, setVariosEspacios] = useState<string[]>([]);
  /** Muros o espacios activados con doble clic: solo estos se arrastran; lo demás desplaza la vista. */
  const [movibles, setMovibles] = useState<string[]>([]);
  const setSeleccion = useCallback((s: Seleccion) => {
    setSeleccionUno(s);
    setVariosEspacios(s?.k === "espacio" ? [s.id] : []);
    setMovibles([]);
  }, []);
  // Al elegir algo en el croquis, el panel pasa a "Lo elegido".
  const hayEleccion = !!seleccion;
  useEffect(() => {
    if (hayEleccion) setSeccion("seleccion");
  }, [hayEleccion, setSeccion]);
  const ultimoToque = useRef<{ t: number; id: string } | null>(null);
  const [grosor, setGrosor] = useState(GROSOR_INICIAL);
  const [angulos, setAngulos] = useState(true);
  const [conIman, setConIman] = useState(true);
  const [vision, setVision] = useState<ModoVision>("dia");
  const [satelite, setSatelite] = usePreferencia("croquis.satelite", true);
  const [opacidadSat, setOpacidadSat] = usePreferencia("croquis.sateliteOpacidad", 45);
  const [cadena, setCadena] = useState<P | null>(null);
  const [cursor, setCursor] = useState<ResultadoIman | null>(null);
  const [ruta, setRuta] = useState<P[]>([]);
  const [largo, setLargo] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const cajaRef = useRef<HTMLDivElement>(null);
  const largoRef = useRef<HTMLInputElement>(null);
  const [tam, setTam] = useState({ ancho: 800, alto: 520 });
  const [vista, setVista] = useState<Vista>({ x: -2, y: -2, w: 34 });
  const vistaRef = useRef(vista);
  vistaRef.current = vista;
  const arrastre = useRef<Arrastre | null>(null);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pellizco = useRef<{ d: number; vista: Vista; cx: number; cy: number } | null>(null);

  const esc = vista.w / Math.max(1, tam.ancho);
  const alto = vista.w * (tam.alto / Math.max(1, tam.ancho));

  const predioNivel = useMemo(() => (predio && nivel ? predio.map((p) => predioACroquis(p, nivel.amarre)) : undefined), [predio, nivel]);
  // Teselas satelitales en el marco del predio; se giran y mueven con el amarre del nivel.
  const teselas = useMemo(() => {
    if (!origenGeo || !predio || predio.length < 3) return [];
    const xs = predio.map((p) => p.x);
    const ys = predio.map((p) => p.y);
    return teselasLocales(origenGeo, { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) });
  }, [origenGeo, predio]);
  const verSatelite = satelite && teselas.length > 0;
  const nombresNivel = useMemo(() => Object.fromEntries(c.niveles.map((n) => [n.id, n.nombre])), [c.niveles]);

  // ── Cambios ──
  const aplicarNivel = useCallback(
    (f: (n: Nivel) => Nivel, op?: { fusionar?: boolean }) => {
      if (!nivel) return;
      hist.aplicar((cc) => ({ ...cc, niveles: cc.niveles.map((n) => (n.id === nivel.id ? f(n) : n)) }), op);
    },
    [hist, nivel],
  );
  const aplicarCroquis = hist.aplicar;

  // ── Tamaño del lienzo ──
  useEffect(() => {
    const el = cajaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setTam({ ancho: e.contentRect.width, alto: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const encuadrar = useCallback(() => {
    if (!nivel) return;
    const pts: P[] = [...nivel.vertices, ...(predioNivel ?? []), ...nivel.simbolos, ...nivel.escaleras];
    if (!pts.length) {
      setVista({ x: -2, y: -2, w: 30 });
      return;
    }
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const margen = 2.5;
    const relacion = tam.alto / Math.max(1, tam.ancho);
    const w = Math.max(x1 - x0 + margen * 2, (y1 - y0 + margen * 2) / relacion, 8);
    const h = w * relacion;
    setVista({ x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w });
  }, [nivel, predioNivel, tam]);

  // Encuadra al abrir, al cambiar de nivel y cuando el lienzo cambia de tamaño la primera vez.
  const encuadrado = useRef<string>("");
  useEffect(() => {
    // Se vuelve a encuadrar al cambiar de nivel o cuando el lienzo cambia mucho de tamaño.
    const clave = `${nivel?.id}:${Math.round(tam.ancho / 120)}:${Math.round(tam.alto / 120)}`;
    if (encuadrado.current === clave || tam.ancho < 50) return;
    encuadrado.current = clave;
    encuadrar();
  }, [nivel?.id, tam.ancho, tam.alto, encuadrar]);

  // Un espacio recién formado pide nombre y tipo.
  const pendientesVistos = useRef(new Set<string>());
  useEffect(() => {
    if (!nivel) return;
    const nuevos = nivel.espacios.filter((e) => e.pendiente && !pendientesVistos.current.has(e.id));
    nuevos.forEach((e) => pendientesVistos.current.add(e.id));
    if (nuevos.length) setSeleccion({ k: "espacio", id: nuevos[0].id });
  }, [nivel, setSeleccion]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  // ── Coordenadas ──
  const aMundo = useCallback((cx: number, cy: number): P => {
    const r = svgRef.current!.getBoundingClientRect();
    const v = vistaRef.current;
    const e = v.w / Math.max(1, r.width);
    return { x: v.x + (cx - r.left) * e, y: v.y + (cy - r.top) * e };
  }, []);

  const ajustar = useCallback(
    (raw: P, origen?: P | null): ResultadoIman => {
      if (!nivel) return { p: raw };
      if (!conIman) {
        if (origen && angulos) return iman({ ...nivel, vertices: [], muros: [] }, raw, { tol: 0, rejilla: 0.01, origen, angulos });
        return { p: { x: Math.round(raw.x * 100) / 100, y: Math.round(raw.y * 100) / 100 } };
      }
      return iman(nivel, raw, { tol: 12 * esc, rejilla: 0.25, origen: origen ?? undefined, angulos, predio: predioNivel });
    },
    [nivel, conIman, angulos, esc, predioNivel],
  );

  const zoom = useCallback((factor: number, centro?: P) => {
    setVista((v) => {
      const h = v.w * (tam.alto / Math.max(1, tam.ancho));
      const c0 = centro ?? { x: v.x + v.w / 2, y: v.y + h / 2 };
      const w = Math.max(2, Math.min(600, v.w * factor));
      const k = w / v.w;
      return { x: c0.x - (c0.x - v.x) * k, y: c0.y - (c0.y - v.y) * k, w };
    });
  }, [tam]);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const rueda = (e: WheelEvent) => {
      e.preventDefault();
      zoom(Math.pow(1.0015, e.deltaY), aMundo(e.clientX, e.clientY));
    };
    el.addEventListener("wheel", rueda, { passive: false });
    return () => el.removeEventListener("wheel", rueda);
  }, [zoom, aMundo]);

  // ── Acciones de dibujo ──
  const terminarCadena = useCallback(() => {
    setCadena(null);
    setLargo("");
  }, []);

  const terminarRuta = useCallback(() => {
    if (ruta.length >= 2) {
      const id = nuevoId("r");
      aplicarNivel((n) => ({ ...n, rutas: [...n.rutas, { id, puntos: ruta }] }));
      setSeleccion({ k: "ruta", id });
    }
    setRuta([]);
  }, [ruta, aplicarNivel, setSeleccion]);

  const colocarMuro = useCallback(
    (p: P) => {
      if (!nivel) return;
      if (!cadena) {
        setCadena(p);
        return;
      }
      if (dist(cadena, p) < EPS) return;
      // Al llegar a una esquina o a un muro que ya existe, el muro termina (cierra el recinto).
      const existia = nivel.vertices.some((v) => dist(v, p) < EPS) || !!muroCercano(nivel, p, EPS);
      const desde = cadena;
      const clase = herramienta === "divisoria" ? "divisoria" : herramienta === "barandal" ? "barandal" : "muro";
      aplicarNivel((n) => agregarMuro(n, desde, p, grosor, clase));
      setLargo("");
      setCadena(existia ? null : p);
    },
    [nivel, cadena, aplicarNivel, grosor, herramienta],
  );

  const colocarConLargo = useCallback(() => {
    const L = Number(largo.replace(",", "."));
    if (!cadena || !(L > 0)) return;
    let ux = 1;
    let uy = 0;
    if (cursor && dist(cursor.p, cadena) > EPS) {
      const d = dist(cursor.p, cadena);
      ux = (cursor.p.x - cadena.x) / d;
      uy = (cursor.p.y - cadena.y) / d;
    }
    colocarMuro({ x: cadena.x + ux * L, y: cadena.y + uy * L });
  }, [largo, cadena, cursor, colocarMuro]);

  const colocar = useCallback(
    (raw: P) => {
      if (!nivel) return;
      if (dibujaTramos(herramienta)) {
        colocarMuro(ajustar(raw, cadena).p);
      } else if (herramienta === "puerta" || herramienta === "ventana") {
        const m = muroCercano(nivel, raw, 16 * esc, { soloFisicos: true });
        if (!m) {
          setAviso(
            muroCercano(nivel, raw, 16 * esc)
              ? "Las líneas divisorias y los barandales no llevan puertas ni ventanas. Cámbialo a muro físico si hace falta."
              : "Toca sobre un muro: las puertas y ventanas van pegadas a un muro.",
          );
          return;
        }
        // La abertura nueva queda seleccionada en el siguiente render.
        pendienteAbertura.current = new Set(nivel.aberturas.map((a) => a.id));
        const clase = herramienta === "ventana" ? "ventana" : clasePuerta;
        aplicarNivel((n) => agregarAbertura(n, m.muro.id, m.t, clase));
      } else if (herramienta === "escalera") {
        const p = ajustar(raw).p;
        const arriba = [...c.niveles].filter((n) => n.nivelPiso > nivel.nivelPiso).sort((a, b) => a.nivelPiso - b.nivelPiso)[0];
        const id = nuevoId("s");
        aplicarCroquis((cc) =>
          agregarEscalera(cc, nivel.id, { id, x: p.x, y: p.y, giro: 0, sentido: "sube", nivelDestino: arriba?.id, ...escaleraInicial(tipoEscalera) }),
        );
        setSeleccion({ k: "escalera", id });
        setHerramienta("seleccionar");
      } else if (herramienta === "ruta") {
        setRuta((r) => [...r, ajustar(raw, r[r.length - 1]).p]);
      } else if (herramienta.startsWith("simbolo:")) {
        const tipo = herramienta.slice(8) as TipoSimbolo;
        const id = nuevoId("y");
        const p = { x: Math.round(raw.x * 20) / 20, y: Math.round(raw.y * 20) / 20 };
        aplicarNivel((n) => ({
          ...n,
          simbolos: [...n.simbolos, { id, tipo, ...p, ...(tipo === "camara" ? { camara: { ...CAMARA_INICIAL, alcance: 6 } } : {}) }],
        }));
        setSeleccion({ k: "simbolo", id });
      }
    },
    [nivel, herramienta, colocarMuro, ajustar, cadena, esc, aplicarNivel, aplicarCroquis, c.niveles, clasePuerta, tipoEscalera, setSeleccion],
  );

  // Selecciona la puerta o ventana recién puesta.
  const pendienteAbertura = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!pendienteAbertura.current || !nivel) return;
    const nueva = nivel.aberturas.find((a) => !pendienteAbertura.current!.has(a.id));
    pendienteAbertura.current = null;
    if (nueva) setSeleccion({ k: "abertura", id: nueva.id });
  }, [nivel, setSeleccion]);

  const borrarSeleccion = useCallback(() => {
    if (!seleccion || !nivel) return;
    const { k, id } = seleccion;
    if (k === "muro") aplicarNivel((n) => borrarMuro(n, id));
    else if (k === "vertice") aplicarNivel((n) => n.muros.filter((m) => m.a === id || m.b === id).reduce((acc, m) => borrarMuro(acc, m.id), n));
    else if (k === "abertura") aplicarNivel((n) => borrarAbertura(n, id));
    else if (k === "escalera") aplicarCroquis((cc) => borrarEscalera(cc, nivel.id, id));
    else if (k === "simbolo") aplicarNivel((n) => ({ ...n, simbolos: n.simbolos.filter((s) => s.id !== id) }));
    else if (k === "ruta") aplicarNivel((n) => ({ ...n, rutas: n.rutas.filter((r) => r.id !== id) }));
    else if (k === "espacio") {
      const ids = variosEspacios.length ? variosEspacios : [id];
      aplicarNivel((n) => ids.reduce((acc, e) => borrarEspacio(acc, e), n));
    }
    setSeleccion(null);
  }, [seleccion, nivel, aplicarNivel, aplicarCroquis, variosEspacios, setSeleccion]);

  // Botón rojo bajo acercar y alejar (y Supr): elimina lo elegido, siempre con confirmación y "Deshacer".
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const nombreSeleccion = useMemo(() => {
    if (!seleccion || !nivel) return null;
    const { k, id } = seleccion;
    if (k === "simbolo") {
      const s = nivel.simbolos.find((x) => x.id === id);
      if (!s) return null;
      return `${defSimbolo(s.tipo).etiqueta} ${nivel.simbolos.filter((x) => x.tipo === s.tipo).indexOf(s) + 1}`;
    }
    if (k === "abertura") {
      const a = nivel.aberturas.find((x) => x.id === id);
      return a ? ETIQUETA_ABERTURA[claseAbertura(a)] : null;
    }
    if (k === "escalera") {
      const e = nivel.escaleras.find((x) => x.id === id);
      return e ? ETIQUETA_ESCALERA[e.tipo ?? "recta"] : null;
    }
    if (k === "muro") {
      const m = nivel.muros.find((x) => x.id === id);
      if (!m) return null;
      const clase = claseMuro(m);
      return clase === "divisoria" ? "Línea divisoria" : clase === "barandal" ? "Barandal" : "Muro";
    }
    if (k === "vertice") return "Esquina y sus muros";
    if (k === "ruta") return "Ruta de evacuación";
    if (k === "espacio") return variosEspacios.length > 1 ? `${variosEspacios.length} espacios` : nivel.espacios.find((x) => x.id === id)?.nombre ?? "Espacio";
    return null;
  }, [seleccion, nivel, variosEspacios]);
  const deshacerRef = useRef(hist.deshacer);
  deshacerRef.current = hist.deshacer;
  const eliminarSeleccion = useCallback(() => {
    const nombre = nombreSeleccion;
    setConfirmarEliminar(false);
    borrarSeleccion();
    toast(`Se eliminó: ${nombre ?? "lo elegido"}`, {
      action: { label: "Deshacer", onClick: () => deshacerRef.current() },
      duration: 6000,
    });
  }, [nombreSeleccion, borrarSeleccion]);

  // ── Teclado ──
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Con un diálogo abierto (p. ej., la confirmación de eliminar), el teclado es del diálogo.
      if (t?.closest?.("[role=dialog],[role=alertdialog]")) return;
      const enCampo = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (enCampo) return;
        e.preventDefault();
        if (e.shiftKey) hist.rehacer();
        else hist.deshacer();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        if (enCampo) return;
        e.preventDefault();
        hist.rehacer();
        return;
      }
      if (enCampo) return;
      if (e.key === "Escape") {
        terminarCadena();
        setRuta([]);
        setSeleccion(null);
      } else if ((e.key === "Delete" || e.key === "Backspace") && seleccion) {
        e.preventDefault();
        setConfirmarEliminar(true);
      } else if (e.key === "Enter" && herramienta === "ruta") {
        terminarRuta();
      } else if (cadena && /^[0-9.,]$/.test(e.key)) {
        e.preventDefault();
        setLargo((l) => l + e.key);
        largoRef.current?.focus();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [hist, terminarCadena, seleccion, cadena, herramienta, terminarRuta, setSeleccion]);

  // ── Puntero ──
  const mantener = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soltarMantener = () => {
    if (mantener.current) clearTimeout(mantener.current);
    mantener.current = null;
  };
  /** Empieza a mover una esquina o un muro (y lo deja elegido). */
  const arrastreDe = (obj: "vertice" | "muro", id: string, raw: P): Arrastre | null => {
    if (!nivel) return null;
    if (obj === "vertice") {
      setSeleccion({ k: "vertice", id });
      return { k: "vertice", id, movio: false };
    }
    const m = nivel.muros.find((w) => w.id === id);
    if (!m) return null;
    setSeleccion({ k: "muro", id });
    const a = nivel.vertices.find((v) => v.id === m.a)!;
    const b = nivel.vertices.find((v) => v.id === m.b)!;
    const L = dist(a, b) || 1;
    const pegados = Object.fromEntries(nivel.simbolos.filter((y) => proyectar(y, a, b).d <= Math.max(0.6, m.grosor)).map((y) => [y.id, { x: y.x, y: y.y }]));
    return { k: "muro", id, inicio: raw, orig: { [a.id]: { x: a.x, y: a.y }, [b.id]: { x: b.x, y: b.y } }, normal: { x: -(b.y - a.y) / L, y: (b.x - a.x) / L }, simbolos: pegados, movio: false };
  };

  /** Arrastre de uno o varios espacios completos, con lo que tienen adentro. */
  const arrastreEspacios = (grupo: string[], raw: P, e: ReactPointerEvent<SVGSVGElement>, tocado: string): Arrastre | null => {
    if (!nivel) return null;
    const vertices: Record<string, P> = {};
    const polis = grupo.map((g) => nivel.espacios.find((x) => x.id === g)).filter((x): x is NonNullable<typeof x> => !!x).map((x) => {
      for (const vid of x.vertices) {
        const v = nivel.vertices.find((w) => w.id === vid);
        if (v) vertices[vid] = { x: v.x, y: v.y };
      }
      return poligonoEspacio(nivel, x);
    });
    const adentro = (p: P) => polis.some((pol) => dentro(p, pol));
    const simbolos = Object.fromEntries(nivel.simbolos.filter(adentro).map((x) => [x.id, { x: x.x, y: x.y }]));
    const escaleras = Object.fromEntries(nivel.escaleras.filter(adentro).map((x) => [x.id, { x: x.x, y: x.y }]));
    return { k: "espacios", inicio: raw, vertices, simbolos, escaleras, cx: e.clientX, cy: e.clientY, movio: false, tocado, shift: e.shiftKey };
  };

  /** Deja listo para moverse un muro o un grupo de espacios (y lo elige). */
  const activar = (k: "muro" | "espacio", id: string) => {
    if (k === "muro") {
      setSeleccion({ k: "muro", id });
      setMovibles([id]);
      setAviso(nivel?.muros.find((m) => m.id === id)?.barandal ? "Barandal listo: arrástralo para moverlo." : "Muro listo: arrástralo para moverlo.");
      return [id];
    }
    const grupo = variosEspacios.length > 1 && variosEspacios.includes(id) ? variosEspacios : [id];
    if (grupo.length === 1) setSeleccion({ k: "espacio", id });
    setMovibles(grupo);
    setAviso(grupo.length > 1 ? `${grupo.length} espacios listos: arrástralos para moverlos.` : "Espacio listo: arrástralo para moverlo completo.");
    return grupo;
  };

  /**
   * Un clic sobre un muro o espacio que no está listo: si se arrastra, desplaza la vista; si solo
   * se toca, lo elige; si se mantiene presionado, queda listo y ya se puede arrastrar.
   */
  const esperarParaMover = (k: "muro" | "espacio", id: string, raw: P, e: ReactPointerEvent<SVGSVGElement>) => {
    const t: Arrastre = { k: "pan", cx: e.clientX, cy: e.clientY, vista: vistaRef.current, movio: false, elegir: { k, id } };
    arrastre.current = t;
    soltarMantener();
    mantener.current = setTimeout(() => {
      if (arrastre.current !== t || t.movio) return;
      const grupo = activar(k, id);
      arrastre.current = k === "muro" ? arrastreDe("muro", id, raw) : arrastreEspacios(grupo, raw, e, id);
      if (k === "muro") setMovibles([id]);
      navigator.vibrate?.(15);
    }, ESPERA_MANTENER);
  };

  const alBajar = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!nivel) return;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* puntero que ya no está activo */
    }
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      pellizco.current = { d: Math.hypot(a.x - b.x, a.y - b.y), vista: vistaRef.current, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      arrastre.current = null;
      return;
    }
    const raw = aMundo(e.clientX, e.clientY);
    const blanco = (e.target as Element).closest("[data-k]");
    const k = blanco?.getAttribute("data-k");
    const id = blanco?.getAttribute("data-id") ?? "";

    // La punta de la cámara, la manija de giro, puertas, ventanas, escaleras y símbolos se
    // arrastran con cualquier herramienta.
    if (k === "camara-punta") {
      arrastre.current = { k: "camara-punta", id, movio: false };
      return;
    }
    if (k === "escalera-giro") {
      setSeleccion({ k: "escalera", id });
      arrastre.current = { k: "giro", id, movio: false };
      return;
    }
    // Con muro, línea divisoria o ruta, un toque sin arrastre sigue colocando el punto.
    const coloca = dibujaTramos(herramienta) || herramienta === "ruta";
    // Si ya estaba elegido, un toque sin arrastre lo deselecciona (al soltar); arrastrarlo no.
    const yaElegido = !!seleccion && seleccion.k === k && seleccion.id === id;
    if (k === "abertura" && nivel.aberturas.some((a) => a.id === id)) {
      if (!coloca) setSeleccion({ k: "abertura", id });
      arrastre.current = { k: "abertura", id, cx: e.clientX, cy: e.clientY, movio: false, coloca, yaElegido };
      return;
    }
    if (k === "simbolo" || k === "escalera") {
      const obj = k === "simbolo" ? nivel.simbolos.find((s) => s.id === id) : nivel.escaleras.find((s) => s.id === id);
      if (obj) {
        if (!coloca) setSeleccion({ k, id });
        arrastre.current = { k, id, dx: obj.x - raw.x, dy: obj.y - raw.y, cx: e.clientX, cy: e.clientY, movio: false, coloca, yaElegido };
        return;
      }
    }
    if (herramienta !== "seleccionar") {
      // Sin un trazo a medias, un muro o una esquina se pueden mover o elegir sin cambiar de herramienta.
      if ((k === "vertice" || k === "muro") && !cadena && ruta.length === 0) {
        const t: Arrastre = { k: "tocado", obj: k, id, cx: e.clientX, cy: e.clientY, inicio: raw, movio: false, mantenido: false, vista: vistaRef.current };
        arrastre.current = t;
        soltarMantener();
        mantener.current = setTimeout(() => {
          if (arrastre.current !== t || t.movio) return;
          t.mantenido = true;
          if (k === "muro") activar("muro", id);
          else setSeleccion({ k: k, id });
          navigator.vibrate?.(15);
        }, ESPERA_MANTENER);
        return;
      }
      arrastre.current = { k: "colocar", cx: e.clientX, cy: e.clientY, movio: false, vista: vistaRef.current };
      return;
    }
    // Doble clic (o doble toque) sobre el mismo muro o espacio: queda listo para moverse.
    const ahora = performance.now();
    const doble = (k === "muro" || k === "espacio") && !e.shiftKey && ultimoToque.current?.id === id && ahora - ultimoToque.current.t < DOBLE_TOQUE;
    ultimoToque.current = k === "muro" || k === "espacio" ? { t: ahora, id } : null;

    if (k === "vertice") {
      arrastre.current = arrastreDe("vertice", id, raw);
    } else if (k === "muro" && nivel.muros.some((m) => m.id === id)) {
      if (movibles.includes(id) || doble) {
        arrastre.current = arrastreDe("muro", id, raw);
        if (doble) activar("muro", id);
        else setMovibles([id]);
        if (doble) ultimoToque.current = null;
      } else {
        esperarParaMover("muro", id, raw, e);
      }
    } else if (k === "espacio" && nivel.espacios.some((x) => x.id === id)) {
      if (e.shiftKey) {
        // Shift: agrega o quita el espacio del grupo; el grupo queda listo para moverse junto.
        const grupo = variosEspacios.includes(id) ? variosEspacios.filter((x) => x !== id) : [...variosEspacios, id];
        const primero = grupo.includes(seleccion?.id ?? "") ? seleccion!.id : grupo[grupo.length - 1];
        setSeleccionUno(primero ? { k: "espacio", id: primero } : null);
        setVariosEspacios(grupo);
        setMovibles(grupo);
        arrastre.current = arrastreEspacios(grupo, raw, e, id);
      } else if (movibles.includes(id)) {
        arrastre.current = arrastreEspacios(movibles.filter((x) => nivel.espacios.some((y) => y.id === x)), raw, e, id);
      } else if (doble) {
        arrastre.current = arrastreEspacios(activar("espacio", id), raw, e, id);
        ultimoToque.current = null;
      } else {
        esperarParaMover("espacio", id, raw, e);
      }
    } else if (k === "ruta") {
      setSeleccion({ k, id });
      arrastre.current = { k: "pan", cx: e.clientX, cy: e.clientY, vista: vistaRef.current, movio: false };
    } else {
      setSeleccion(null);
      arrastre.current = { k: "pan", cx: e.clientX, cy: e.clientY, vista: vistaRef.current, movio: false };
    }
  };

  const alMover = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!nivel) return;
    if (punteros.current.has(e.pointerId)) punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pellizco.current && punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const pz = pellizco.current;
      const r = svgRef.current!.getBoundingClientRect();
      const e0 = pz.vista.w / r.width;
      const w = Math.max(2, Math.min(600, pz.vista.w * (pz.d / Math.max(1, d))));
      const e1 = w / r.width;
      const cx = (a.x + b.x) / 2 - r.left;
      const cy = (a.y + b.y) / 2 - r.top;
      const mundo = { x: pz.vista.x + (pz.cx - r.left) * e0, y: pz.vista.y + (pz.cy - r.top) * e0 };
      setVista({ x: mundo.x - cx * e1, y: mundo.y - cy * e1, w });
      return;
    }
    const raw = aMundo(e.clientX, e.clientY);
    let ar = arrastre.current;
    if (ar?.k === "tocado") {
      if (Math.hypot(e.clientX - ar.cx, e.clientY - ar.cy) < ESPERA_ARRASTRE) return;
      soltarMantener();
      // Un muro que no está listo (doble clic o mantener presionado) no se arrastra: se desplaza la vista.
      const nuevo: Arrastre | null =
        ar.obj === "muro" && !ar.mantenido && !movibles.includes(ar.id)
          ? { k: "pan", cx: ar.cx, cy: ar.cy, vista: ar.vista, movio: false }
          : arrastreDe(ar.obj, ar.id, ar.inicio);
      if (nuevo?.k === "muro") setMovibles([ar.id]);
      arrastre.current = nuevo;
      ar = nuevo;
    }
    if (!ar) {
      if (dibujaTramos(herramienta)) setCursor(ajustar(raw, cadena));
      else if (herramienta === "ruta") setCursor(ajustar(raw, ruta[ruta.length - 1]));
      else if (cursor) setCursor(null);
      return;
    }
    if (ar.k === "pan" || ar.k === "colocar") {
      const dx = e.clientX - ar.cx;
      const dy = e.clientY - ar.cy;
      if (!ar.movio && Math.hypot(dx, dy) < ESPERA_ARRASTRE) {
        if (dibujaTramos(herramienta)) setCursor(ajustar(raw, cadena));
        return;
      }
      if (!ar.movio) soltarMantener();
      ar.movio = true;
      const e0 = ar.vista.w / svgRef.current!.getBoundingClientRect().width;
      setVista({ ...ar.vista, x: ar.vista.x - dx * e0, y: ar.vista.y - dy * e0 });
      return;
    }
    if (ar.k === "espacios") {
      if (!ar.movio && Math.hypot(e.clientX - ar.cx, e.clientY - ar.cy) < ESPERA_ARRASTRE) return;
      const primeroE = !ar.movio;
      ar.movio = true;
      const dx = Math.round((raw.x - ar.inicio.x) / 0.05) * 0.05;
      const dy = Math.round((raw.y - ar.inicio.y) / 0.05) * 0.05;
      const mas = (o: P) => ({ x: o.x + dx, y: o.y + dy });
      const nid = nivel.id;
      aplicarCroquis(
        (cc) => {
          let c2: Croquis = {
            ...cc,
            niveles: cc.niveles.map((n) =>
              n.id !== nid
                ? n
                : {
                    ...moverVerticesLibre(n, Object.fromEntries(Object.entries(ar.vertices).map(([v, o]) => [v, mas(o)]))),
                    simbolos: n.simbolos.map((y) => (ar.simbolos[y.id] ? { ...y, ...mas(ar.simbolos[y.id]) } : y)),
                  },
            ),
          };
          for (const [sid, o] of Object.entries(ar.escaleras)) c2 = cambiarEscalera(c2, nid, sid, mas(o));
          return c2;
        },
        { fusionar: !primeroE },
      );
      return;
    }
    if ((ar.k === "abertura" || ar.k === "escalera" || ar.k === "simbolo") && !ar.movio) {
      // Un temblor del dedo no es arrastre: así un toque solo selecciona.
      if (Math.hypot(e.clientX - ar.cx, e.clientY - ar.cy) < ESPERA_ARRASTRE) return;
      setSeleccion({ k: ar.k, id: ar.id });
    }
    const primero = !ar.movio;
    ar.movio = true;
    const op = { fusionar: !primero };
    if (ar.k === "vertice") {
      const sin: Nivel = { ...nivel, vertices: nivel.vertices.filter((v) => v.id !== ar.id), muros: nivel.muros.filter((m) => m.a !== ar.id && m.b !== ar.id) };
      const p = conIman ? iman(sin, raw, { tol: 12 * esc, rejilla: 0.05, predio: predioNivel }).p : raw;
      aplicarNivel((n) => moverVerticesLibre(n, { [ar.id]: p }), op);
    } else if (ar.k === "muro") {
      const d = (raw.x - ar.inicio.x) * ar.normal.x + (raw.y - ar.inicio.y) * ar.normal.y;
      const paso = Math.round(d / 0.05) * 0.05;
      const cambios: Record<string, P> = {};
      for (const [vid, o] of Object.entries(ar.orig)) cambios[vid] = { x: o.x + ar.normal.x * paso, y: o.y + ar.normal.y * paso };
      const sim = ar.simbolos;
      aplicarNivel(
        (n) => ({
          ...moverVerticesLibre(n, cambios),
          simbolos: n.simbolos.map((y) => (sim[y.id] ? { ...y, x: sim[y.id].x + ar.normal.x * paso, y: sim[y.id].y + ar.normal.y * paso } : y)),
        }),
        op,
      );
    } else if (ar.k === "abertura") {
      // Se desliza por su muro; solo cambia de muro si el puntero se aleja claramente del suyo.
      aplicarNivel((n) => deslizarAbertura(n, ar.id, raw, 30 * esc), op);
    } else if (ar.k === "giro") {
      const s = nivel.escaleras.find((x) => x.id === ar.id);
      if (s) {
        const giro = giroConPaso(anguloHacia(s, raw), giroLibre || e.shiftKey);
        // Siempre se aplica (aunque el giro no cambie) para que todo el arrastre sea un solo paso de deshacer.
        aplicarCroquis((cc) => cambiarEscalera(cc, nivel.id, ar.id, { giro }), op);
      }
    } else if (ar.k === "escalera") {
      const x = Math.round((raw.x + ar.dx) * 20) / 20;
      const y = Math.round((raw.y + ar.dy) * 20) / 20;
      aplicarCroquis((cc) => cambiarEscalera(cc, nivel.id, ar.id, { x, y }), op);
    } else if (ar.k === "simbolo") {
      const x = Math.round((raw.x + ar.dx) * 20) / 20;
      const y = Math.round((raw.y + ar.dy) * 20) / 20;
      aplicarNivel((n) => ({ ...n, simbolos: n.simbolos.map((s) => (s.id === ar.id ? { ...s, x, y } : s)) }), op);
    } else if (ar.k === "camara-punta") {
      aplicarNivel(
        (n) => ({
          ...n,
          simbolos: n.simbolos.map((s) => {
            if (s.id !== ar.id || !s.camara) return s;
            const direccion = Math.round(((Math.atan2(raw.x - s.x, -(raw.y - s.y)) * 180) / Math.PI + 360) % 360);
            const alcance = Math.max(1, Math.round(dist(s, raw) * 10) / 10);
            return { ...s, camara: { ...s.camara, direccion, alcance } };
          }),
        }),
        op,
      );
    }
  };

  const alSubir = (e: ReactPointerEvent<SVGSVGElement>) => {
    punteros.current.delete(e.pointerId);
    if (pellizco.current) {
      if (punteros.current.size < 2) pellizco.current = null;
      arrastre.current = null;
      return;
    }
    soltarMantener();
    const ar = arrastre.current;
    arrastre.current = null;
    if (!ar) return;
    if (ar.k === "tocado") {
      // Toque corto: con muro, puerta, ventana, barandal o ruta la herramienta actúa; con las demás se elige.
      if (ar.mantenido) return;
      if (dibujaTramos(herramienta) || herramienta === "ruta" || herramienta === "puerta" || herramienta === "ventana") colocar(aMundo(e.clientX, e.clientY));
      else setSeleccion({ k: ar.obj, id: ar.id });
      return;
    }
    if (ar.k === "colocar" && !ar.movio) colocar(aMundo(e.clientX, e.clientY));
    if (ar.k === "pan" && !ar.movio && ar.elegir) {
      const el = ar.elegir;
      // Un toque sobre un espacio del grupo deja solo ese espacio elegido.
      if (!(el.k === "espacio" && seleccion?.k === "espacio" && seleccion.id === el.id && variosEspacios.length <= 1)) setSeleccion(el);
    }
    if ((ar.k === "abertura" || ar.k === "escalera" || ar.k === "simbolo") && !ar.movio && ar.coloca) colocar(aMundo(e.clientX, e.clientY));
    if ((ar.k === "abertura" || ar.k === "escalera" || ar.k === "simbolo") && !ar.movio && !ar.coloca && ar.yaElegido) setSeleccion(null);
    if (ar.k === "espacios" && !ar.movio && !ar.shift && variosEspacios.length > 1 && !movibles.includes(ar.tocado)) setSeleccion({ k: "espacio", id: ar.tocado });
    if ((ar.k === "vertice" || ar.k === "muro" || ar.k === "espacios") && ar.movio) aplicarNivel(asentar, { fusionar: true });
  };

  const alDobleClic = () => {
    if (dibujaTramos(herramienta)) terminarCadena();
    if (herramienta === "ruta") terminarRuta();
  };

  const elegir = (h: HerramientaCroquis) => {
    terminarCadena();
    setRuta([]);
    setCursor(null);
    setHerramienta(h);
  };

  if (!nivel) return null;

  const boton = (h: HerramientaCroquis, etiqueta: string, icono: React.ReactNode, pegado = false) => (
    <button
      key={h}
      type="button"
      onClick={() => elegir(h)}
      aria-pressed={herramienta === h}
      className={`flex shrink-0 items-center gap-1.5 border px-3 py-2 text-[13px] font-medium ${pegado ? "rounded-l-md" : "rounded-md"} ${
        herramienta === h ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto hover:bg-pn-calido"
      }`}
    >
      {icono}
      {etiqueta}
    </button>
  );

  /** Un solo botón con flecha: despliega los tipos y, al elegir uno, activa la herramienta. */
  const botonConTipo = <T extends string>(
    h: HerramientaCroquis, icono: React.ReactNode, valor: T, opciones: readonly T[], etiquetas: Record<T, string>, cambiar: (v: T) => void, aria: string,
    iconos?: (v: T) => React.ReactNode,
  ) => (
    <MenuTipo<T>
      key={h}
      valor={valor}
      opciones={opciones}
      etiquetas={etiquetas}
      icono={icono}
      iconos={iconos}
      activo={herramienta === h}
      aria={aria}
      onElegir={(v) => {
        cambiar(v);
        elegir(h);
      }}
    />
  );

  const previo = dibujaTramos(herramienta) && cadena && cursor && dist(cadena, cursor.p) > 0.04 ? { desde: cadena, hasta: cursor.p } : null;
  const ultimaRuta = ruta[ruta.length - 1];

  return (
    <div className="flex flex-col gap-3 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div ref={barra} className="barra-herramientas flex cursor-grab gap-1.5 overflow-x-auto pb-1">
          {boton("seleccionar", "Seleccionar", <MousePointer2 className="h-4 w-4" />)}
          {boton("muro", "Muro", <PenLine className="h-4 w-4" />)}
          {boton("divisoria", "Línea divisoria", <span aria-hidden className="block w-4 border-t-2 border-dashed border-current" />)}
          {botonConTipo<SubtipoPuerta>("puerta", <DoorOpen className="h-4 w-4" />, clasePuerta, SUBTIPOS_PUERTA, ETIQUETA_ABERTURA, setClasePuerta, "Tipo de puerta", (v) => <IconoAbertura clase={v} />)}
          {boton("ventana", "Ventana", <AppWindow className="h-4 w-4" />)}
          {boton("barandal", "Barandal", <Fence className="h-4 w-4" />)}
          {botonConTipo("escalera", <span className="text-[15px] leading-none">⌸</span>, tipoEscalera, TIPOS_ESCALERA, ETIQUETA_ESCALERA, setTipoEscalera, "Tipo de escalera, rampa o elevador")}
          {boton("ruta", "Ruta", <Route className="h-4 w-4" />)}
          <button
            type="button"
            onClick={() => setCatalogoAbierto((v) => !v)}
            aria-expanded={catalogoAbierto}
            className={`flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-2 text-[13px] font-medium ${
              herramienta.startsWith("simbolo:") ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto hover:bg-pn-calido"
            }`}
          >
            {herramienta.startsWith("simbolo:") ? <Glifo tipo={herramienta.slice(8) as TipoSimbolo} tam={16} /> : <Plus className="h-4 w-4" />}
            {herramienta.startsWith("simbolo:") ? defSimbolo(herramienta.slice(8)).etiqueta : "Elemento"}
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
        {catalogoAbierto && (
          <div className="max-h-[45vh] overflow-y-auto rounded-md border border-pn-borde bg-white p-2.5">
            <SelectorSimbolos
              activo={herramienta.startsWith("simbolo:") ? (herramienta.slice(8) as TipoSimbolo) : null}
              elegir={(t) => {
                elegir(`simbolo:${t}`);
                setCatalogoAbierto(false);
              }}
              crear={crearPersonal ?? (() => undefined)}
              editar={editarPersonal}
              personales={personales}
            />
          </div>
        )}

        <div ref={cajaRef} className="relative h-[62vh] min-h-[360px] overflow-hidden rounded-md border border-pn-borde bg-white lg:h-[calc(100dvh-300px)]">
          <svg
            ref={svgRef}
            className="absolute inset-0 h-full w-full touch-none select-none"
            viewBox={`${vista.x} ${vista.y} ${vista.w} ${alto}`}
            preserveAspectRatio="xMinYMin meet"
            onPointerDown={alBajar}
            onPointerMove={alMover}
            onPointerUp={alSubir}
            onPointerCancel={alSubir}
            onPointerLeave={() => !arrastre.current && setCursor(null)}
            onDoubleClick={alDobleClic}
            style={{ cursor: herramienta === "seleccionar" ? "default" : "crosshair" }}
            role="application"
            aria-label={`Croquis del nivel ${nivel.nombre}`}
          >
            <defs>
              <pattern id="rejilla-1m" width={1} height={1} patternUnits="userSpaceOnUse">
                <path d="M1 0H0V1" fill="none" stroke="#E7EAEE" strokeWidth={Math.max(0.005, 0.6 * esc)} />
              </pattern>
              <pattern id="rejilla-5m" width={5} height={5} patternUnits="userSpaceOnUse">
                <rect width={5} height={5} fill="url(#rejilla-1m)" />
                <path d="M5 0H0V5" fill="none" stroke="#D3D8DF" strokeWidth={Math.max(0.01, 1 * esc)} />
              </pattern>
              <marker id="flecha-ruta" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill="#1B7F3B" />
              </marker>
            </defs>
            <rect x={vista.x} y={vista.y} width={vista.w} height={alto} fill={esc < 0.08 ? "url(#rejilla-5m)" : "#FFFFFF"} />

            {verSatelite && (
              <g transform={`rotate(${-nivel.amarre.giro}) translate(${-nivel.amarre.x} ${-nivel.amarre.y})`} opacity={opacidadSat / 100} pointerEvents="none" data-k="satelite">
                {teselas.map((t) => (
                  <image key={t.url} href={t.url} x={t.x} y={t.y} width={t.w + 0.05} height={t.h + 0.05} preserveAspectRatio="none" />
                ))}
              </g>
            )}

            <CroquisDibujo nivel={nivel} nombresNivel={nombresNivel} seleccion={seleccion} espaciosSel={variosEspacios} esc={esc} predio={predioNivel} mostrarVertices={herramienta === "seleccionar" || (!cadena && ruta.length === 0)} vision={vision} translucido={verSatelite} movibles={movibles} />

            {/* Tramo en curso */}
            {previo && (
              <g pointerEvents="none">
                {herramienta === "barandal" ? (
                  <g>
                    <line x1={previo.desde.x} y1={previo.desde.y} x2={previo.hasta.x} y2={previo.hasta.y} stroke="#1D4ED8" strokeWidth={Math.max(0.06, 6 * esc)} strokeOpacity={0.5} strokeDasharray={`${1.5 * esc} ${4 * esc}`} />
                    <line x1={previo.desde.x} y1={previo.desde.y} x2={previo.hasta.x} y2={previo.hasta.y} stroke="#1D4ED8" strokeWidth={Math.max(0.012, 1 * esc)} />
                  </g>
                ) : herramienta === "divisoria" ? (
                  <line x1={previo.desde.x} y1={previo.desde.y} x2={previo.hasta.x} y2={previo.hasta.y} stroke="#1D4ED8" strokeWidth={Math.max(0.015, 1.6 * esc)} strokeDasharray={`${7 * esc} ${4 * esc}`} />
                ) : (
                  <line x1={previo.desde.x} y1={previo.desde.y} x2={previo.hasta.x} y2={previo.hasta.y} stroke="#1D4ED8" strokeWidth={grosor} strokeOpacity={0.45} strokeLinecap="square" />
                )}
                <text x={(previo.desde.x + previo.hasta.x) / 2} y={(previo.desde.y + previo.hasta.y) / 2 - 10 * esc} fontSize={13 * esc} textAnchor="middle" fill="#1D4ED8" fontWeight={700}>
                  {dist(previo.desde, previo.hasta).toFixed(2)} m
                </text>
              </g>
            )}
            {herramienta === "ruta" && ruta.length > 0 && (
              <polyline points={[...ruta, ...(cursor ? [cursor.p] : [])].map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#1B7F3B" strokeWidth={Math.max(0.08, 4 * esc)} strokeDasharray={`${6 * esc} ${4 * esc}`} pointerEvents="none" />
            )}
            {cursor?.linea && (
              <line x1={cursor.linea[0].x} y1={cursor.linea[0].y} x2={cursor.linea[1].x} y2={cursor.linea[1].y} stroke="#F59E0B" strokeWidth={Math.max(0.01, 1 * esc)} strokeDasharray={`${4 * esc} ${3 * esc}`} pointerEvents="none" />
            )}
            {cursor && (dibujaTramos(herramienta) || herramienta === "ruta") && (
              <circle cx={cursor.p.x} cy={cursor.p.y} r={5 * esc} fill={cursor.guia === "vertice" || cursor.guia === "muro" || cursor.guia === "predio" ? "#F59E0B" : "#1D4ED8"} pointerEvents="none" />
            )}
            {cadena && <circle cx={cadena.x} cy={cadena.y} r={5 * esc} fill="#1D4ED8" pointerEvents="none" />}
            {ultimaRuta && <circle cx={ultimaRuta.x} cy={ultimaRuta.y} r={5 * esc} fill="#1B7F3B" pointerEvents="none" />}
          </svg>
          {verSatelite && (
            <span className="pointer-events-none absolute bottom-1 left-1 max-w-[70%] truncate rounded bg-white/80 px-1.5 text-[10px] text-pn-sub">Imagen: {ATRIBUCION_ESRI.replace("Source: ", "")}</span>
          )}

          {/* Capas: el fondo satelital del predio se prende y apaga a la vista */}
          {teselas.length > 0 && (
            <button
              type="button"
              onClick={() => setSatelite(!satelite)}
              aria-pressed={satelite}
              aria-label={`Capas: ${satelite ? "satélite" : "solo plano"}`}
              title={satelite ? "Quitar el fondo satelital" : "Poner el fondo satelital"}
              className={`absolute left-2 top-2 z-10 flex min-h-[40px] items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-medium shadow-sm ${satelite ? "border-pn-navy bg-pn-navy text-white" : "border-pn-borde bg-white text-pn-texto"}`}
            >
              <Layers className="h-4 w-4" aria-hidden /> {satelite ? "Satélite" : "Plano"}
            </button>
          )}

          {/* Controles sobre el lienzo */}
          <div className="absolute right-2 top-2 flex flex-col gap-1">
            {[
              { t: "Deshacer (Ctrl+Z)", i: <Undo2 className="h-4 w-4" />, f: hist.deshacer, ok: hist.puedeDeshacer },
              { t: "Rehacer (Ctrl+Y)", i: <Redo2 className="h-4 w-4" />, f: hist.rehacer, ok: hist.puedeRehacer },
              { t: "Acercar", i: <ZoomIn className="h-4 w-4" />, f: () => zoom(0.7), ok: true },
              { t: "Alejar", i: <ZoomOut className="h-4 w-4" />, f: () => zoom(1.4), ok: true },
              { t: "Encuadrar el nivel", i: <Maximize className="h-4 w-4" />, f: encuadrar, ok: true },
              vision === "dia"
                ? { t: "Ver las cámaras de noche (alcance del infrarrojo)", i: <Moon className="h-4 w-4" />, f: () => setVision("noche"), ok: true }
                : { t: "Ver las cámaras de día", i: <Sun className="h-4 w-4" />, f: () => setVision("dia"), ok: true },
            ].map((b) => (
              <Fragment key={b.t}>
                <button type="button" title={b.t} aria-label={b.t} disabled={!b.ok} onClick={b.f} className="flex h-10 w-10 items-center justify-center rounded-md border border-pn-borde bg-white text-pn-texto shadow-sm disabled:opacity-40 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
                  {b.i}
                </button>
                {b.t === "Alejar" && (
                  <BotonEliminar
                    variante="croquis"
                    nombre={nombreSeleccion}
                    confirmando={confirmarEliminar}
                    setConfirmando={setConfirmarEliminar}
                    onEliminar={eliminarSeleccion}
                  />
                )}
              </Fragment>
            ))}
          </div>

          {dibujaTramos(herramienta) && cadena && (
            <div className="absolute bottom-2 left-2 right-14 flex flex-wrap items-center gap-2 rounded-md border border-pn-borde bg-white/95 p-2 shadow-sm">
              <label className="flex items-center gap-1.5 text-[13px] text-pn-texto">
                Largo
                <input
                  ref={largoRef}
                  inputMode="decimal"
                  value={largo}
                  onChange={(e) => setLargo(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") colocarConLargo();
                    if (e.key === "Escape") terminarCadena();
                  }}
                  placeholder="m"
                  className="w-20 rounded border border-pn-borde px-2 py-1.5 text-[14px]"
                />
                m
              </label>
              <button type="button" onClick={colocarConLargo} className="rounded-md bg-pn-navy px-3 py-1.5 text-[13px] font-medium text-white">Poner tramo</button>
              <button type="button" onClick={terminarCadena} className="rounded-md border border-pn-borde px-3 py-1.5 text-[13px]">{herramienta === "divisoria" ? "Terminar línea" : herramienta === "barandal" ? "Terminar barandal" : "Terminar muro"}</button>
            </div>
          )}
          {herramienta === "ruta" && ruta.length > 0 && (
            <div className="absolute bottom-2 left-2 flex gap-2 rounded-md border border-pn-borde bg-white/95 p-2 shadow-sm">
              <button type="button" onClick={terminarRuta} className="rounded-md bg-[#1B7F3B] px-3 py-1.5 text-[13px] font-medium text-white">Terminar ruta</button>
              <button type="button" onClick={() => setRuta([])} className="rounded-md border border-pn-borde px-3 py-1.5 text-[13px]">Cancelar</button>
            </div>
          )}
          {aviso && (
            <div role="status" className="absolute left-1/2 top-2 max-w-[80%] -translate-x-1/2 rounded-md bg-pn-navy px-3 py-2 text-[13px] text-white shadow">
              {aviso}
            </div>
          )}
        </div>
        <p className="text-[12.5px] text-pn-sub">
          {herramienta.startsWith("simbolo:") ? `Toca dónde va: ${SIMBOLOS[herramienta.slice(8) as TipoSimbolo].etiqueta.toLowerCase()}.` : AYUDA[herramienta]}
          {herramienta !== "seleccionar" && AYUDA_COMUN}
        </p>
      </div>

      <RielPestanas pestanas={SECCIONES_CROQUIS} activa={seccion} abierto={verLateral} elegir={abrirSeccion} alternar={setVerLateral} />

      <aside
        aria-hidden={!verLateral || undefined}
        ref={(el) => el && (verLateral ? el.removeAttribute("inert") : el.setAttribute("inert", ""))}
        className={`w-full shrink-0 transition-[width,opacity,margin] duration-300 ease-out motion-reduce:transition-none lg:overflow-hidden ${verLateral ? "lg:w-[330px] lg:opacity-100" : "lg:-ml-3 lg:w-0 lg:opacity-0"}`}
      >
        <div className="lg:w-[330px]">
        <h2 className="mb-2 hidden px-0.5 text-[13px] font-semibold text-pn-texto lg:block">{SECCIONES_CROQUIS.find((x) => x.id === seccion)?.etiqueta}</h2>
        <div className="mb-2"><FilaPestanas pestanas={SECCIONES_CROQUIS} activa={seccion} elegir={abrirSeccion} /></div>
        <CroquisPanel
          seccion={seccion}
          onHallazgo={onHallazgo}
          croquis={c}
          nivel={nivel}
          setNivelId={(id) => {
            setNivelId(id);
            setSeleccion(null);
            terminarCadena();
          }}
          seleccion={seleccion}
          cuantosEspacios={variosEspacios.length}
          espaciosElegidos={variosEspacios}
          setSeleccion={setSeleccion}
          aplicarNivel={aplicarNivel}
          aplicarCroquis={aplicarCroquis}
          borrarSeleccion={borrarSeleccion}
          grosor={grosor}
          setGrosor={setGrosor}
          angulos={angulos}
          setAngulos={setAngulos}
          conIman={conIman}
          setConIman={setConIman}
          giroLibre={giroLibre}
          setGiroLibre={setGiroLibre}
          predio={predioNivel}
          hayImagen={teselas.length > 0}
          satelite={satelite}
          setSatelite={setSatelite}
          opacidadSat={opacidadSat}
          setOpacidadSat={setOpacidadSat}
        />
        </div>
      </aside>
    </div>
  );
}
