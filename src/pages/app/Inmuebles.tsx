// Módulo Inmuebles y plano (Documento 04 de M-DESR), para teléfono y computadora.
// Guarda al instante en este navegador; los inmuebles ligados a un proyecto se suben además a la base
// (sites + site_plans) cuando existe la columna de la propuesta 14. Un proyecto puede tener varios inmuebles.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Building2, Check, ChevronRight, Cloud, CloudOff, FileText, FolderOpen, HardDrive, Layers, Loader2, Map as MapaIcono, Maximize2, Minimize2, Moon, PencilRuler, Plus, Sun, Undo2, X } from "lucide-react";
import type { ModoVision } from "@/lib/plano/camaraOptica";
import { supabase } from "@/integrations/supabase/client";
import { useGps } from "@/hooks/useGps";
import { toast } from "sonner";
import { usePreferencia } from "@/hooks/usePreferencia";
import { useEsAncho } from "@/hooks/useEsAncho";
import { CajonInferior } from "@/components/plano/CajonInferior";
import { ALTO_CERRADO, type NivelCajon } from "@/lib/plano/cajon";
import { VolverAlProyecto } from "@/components/app/proyecto/VolverAlProyecto";
import { HistorialCambios } from "@/lib/plano/historial";
import { BotonBorrar, BotonPanel } from "@/components/plano/BotonesPanel";
import { AyudaUbicacionDialog } from "@/components/plano/AyudaUbicacionDialog";
import { aLocal, area, distancia, fmtM, fmtM2, lados, ORIENTACION_ETIQUETA, ORIENTACIONES, verticesPorTramos, type LngLat } from "@/lib/plano/geo";
import { cargar, datosIniciales, ESTADO_INFO, ESTADOS, guardar, nuevoInmueble, type Datos, type Inmueble, type VerticePredio } from "@/lib/plano/inmuebles";
import { borrarDeNube, cargarDeNube, mensajeNube, nombreProyecto, pendienteDeSubir, revisarNube, subirInmueble, unirConNube, type EstadoNube, type ProyectoPlano } from "@/lib/plano/nube";
import { CAMARA_INICIAL, registrarPersonalizados, SIMBOLOS, type SimboloPersonal, type TipoSimbolo } from "@/lib/plano/simbolos";
import { nuevoId, type Croquis, type P } from "@/lib/plano/croquis";
import { MapaInmuebles, type HerramientaMapa, type MapaHandle } from "@/components/plano/MapaInmuebles";
import { fondosDisponibles, type Fondo } from "@/lib/plano/fondos";
import { PanelExterior, type Cliente, type VerSituacion } from "@/components/plano/PanelExterior";
import { SECCIONES_EXTERIOR, type SeccionExterior } from "@/components/plano/secciones";
import { FilaPestanas, RielPestanas } from "@/components/plano/RielPestanas";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PdfPreviewDialog, type PdfPreview } from "@/components/app/PdfPreviewDialog";
import { previewPlanoPdf, TIPO_DOCUMENTO_ETIQUETA, type TipoDocumentoPlano } from "@/lib/plano/planoPdf";
import { CroquisEditor } from "@/components/plano/CroquisEditor";
import { BarraTrabajo } from "@/components/plano/BarraTrabajo";
import { ListaElementosMapa } from "@/components/plano/ListaElementosMapa";
import type { FilaLista } from "@/lib/plano/listaElementos";
import { ExpedienteContexto, diagnosticoParaEvidencia, type EstadoExpediente } from "@/lib/plano/expediente";
import { listarDiagnosticos, subirEvidencia } from "@/lib/mdesr/consultas";
import { BotonEliminar } from "@/components/plano/BotonEliminar";
import { nombreEnMapa, tieneEvidencias } from "@/lib/plano/listaElementos";
import { ajustarAEsquina, type AccionTrabajo, colocarConConfirmacion, estaColocando } from "@/lib/plano/trabajoMapa";

const AYUDA_MAPA: Partial<Record<HerramientaMapa, string>> = {
  ubicar: "Toca el mapa donde está el inmueble.",
  vertices: "Toca cada esquina del predio, en orden. Usa “Quitar el último” si te equivocas y “Cerrar predio” al terminar.",
  editar: "Arrastra un vértice para moverlo. Tócalo para elegirlo y borrarlo. El “+” naranja agrega un vértice en ese lado.",
  hallazgo: "Toca el lugar del hallazgo. Después pon título y foto en el panel.",
  ruta: "Toca cada punto de la ruta, en orden hacia el punto de reunión. Toca el último punto otra vez para terminar.",
};

/** Ajusta la lista de colindancias al número de lados del predio. */
const ajustarColindancias = (cols: Inmueble["colindancias"], n: number) => {
  const r = cols.slice(0, n);
  while (r.length < n) r.push({});
  return r;
};

/**
 * Colindancias de un predio nuevo: cada lado hereda los datos del lado anterior que daba
 * hacia la misma orientación (al volver a trazar, el orden de los lados puede cambiar).
 */
function colindanciasPorOrientacion(anterior: Inmueble, nuevo: LngLat[]): Inmueble["colindancias"] {
  const viejos = lados(anterior.perimetro.map((v) => [v.lng, v.lat]));
  const usados = new Set<number>();
  return lados(nuevo).map((l) => {
    const previo = viejos.find((v) => !usados.has(v.indice) && (anterior.colindancias[v.indice]?.orientacion ?? v.orientacion) === l.orientacion);
    if (!previo) return {};
    usados.add(previo.indice);
    const { tipo, descripcion } = anterior.colindancias[previo.indice] ?? {};
    return { tipo, descripcion };
  });
}

/** Contorno del predio en metros, con el origen en la esquina noroeste (el marco del croquis). */
function predioLocal(inm: Inmueble): P[] | undefined {
  const origen = origenPredio(inm);
  if (!origen) return undefined;
  return inm.perimetro.map((v) => aLocal(origen, [v.lng, v.lat]));
}

/** Esquina noroeste del predio: el origen del marco del croquis. */
function origenPredio(inm: Inmueble): LngLat | undefined {
  if (inm.perimetro.length < 3) return undefined;
  return [Math.min(...inm.perimetro.map((v) => v.lng)), Math.max(...inm.perimetro.map((v) => v.lat))];
}

const sb = supabase as unknown as SupabaseClient;

const leerSesion = (k: string): string | null => {
  try {
    return sessionStorage.getItem(`stratec.plano.${k}`);
  } catch {
    return null;
  }
};
const guardarSesion = (k: string, v: string | null) => {
  try {
    if (v === null) sessionStorage.removeItem(`stratec.plano.${k}`);
    else sessionStorage.setItem(`stratec.plano.${k}`, v);
  } catch {
    /* sin almacenamiento */
  }
};

export default function Inmuebles() {
  const [datos, setDatos] = useState<Datos>(cargar);
  const [selId, setSelId] = useState<string | null>(() => leerSesion("sel"));
  const [vista, setVista] = useState<"mapa" | "croquis">(() => (leerSesion("vista") === "croquis" ? "croquis" : "mapa"));
  const [verticeSel, setVerticeSel] = useState<number | null>(null);
  const [verSituacion, setVerSituacion] = useState<VerSituacion>("todo");
  const [listaAbierta, setListaAbierta] = useState(false);
  const [hallazgoSel, setHallazgoSel] = useState<string | null>(null);
  // Documento del plano (mismo diseño que la propuesta económica).
  const [docAbierto, setDocAbierto] = useState(false);
  const [tipoDoc, setTipoDoc] = useState<TipoDocumentoPlano>("diagnostico");
  const [firmas, setFirmas] = useState({ elaboro: "", reviso: "" });
  const [generando, setGenerando] = useState(false);
  const [errorDoc, setErrorDoc] = useState<string | null>(null);
  const [vistaPdf, setVistaPdf] = useState<PdfPreview | null>(null);
  const generarDocumento = async () => {
    if (!sel) return;
    setGenerando(true);
    setErrorDoc(null);
    try {
      const p = await previewPlanoPdf({ inm: sel, tipo: tipoDoc, elaboro: firmas.elaboro.trim() || undefined, reviso: firmas.reviso.trim() || undefined });
      setDocAbierto(false);
      setVistaPdf(p);
    } catch (e) {
      setErrorDoc(e instanceof Error ? e.message : "No se pudo generar el documento.");
    } finally {
      setGenerando(false);
    }
  };
  // Predio por medidas: punto de inicio y tramos (largo y rumbo).
  const [inicioMedidas, setInicioMedidas] = useState<LngLat | null>(null);
  const [tramos, setTramos] = useState<{ largo: string; rumbo: string }[]>([{ largo: "", rumbo: "90" }]);
  const verticesMedidas = useMemo(
    () => (inicioMedidas ? verticesPorTramos(inicioMedidas, tramos.map((t) => ({ largo: Number(t.largo.replace(",", ".")) || 0, rumbo: Number(t.rumbo) || 0 }))) : []),
    [inicioMedidas, tramos],
  );
  const [herramienta, setHerramienta] = useState<HerramientaMapa>("navegar");
  const [elementoSel, setElementoSel] = useState<string | null>(null);
  // Paneles ocultables para dar más espacio al mapa (se recuerdan en este navegador).
  const [verLista, setVerLista] = usePreferencia("inmuebles.lista", true);
  const [verLateral, setVerLateral] = usePreferencia("inmuebles.lateral", true);
  // En teléfono el panel es un cajón inferior encima del mapa; su altura se recuerda.
  const esAncho = useEsAncho();
  const [nivelCajon, setNivelCajon] = usePreferencia<NivelCajon>("inmuebles.cajon", "medio");
  const [arrastrandoElemento, setArrastrandoElemento] = useState(false);
  // Modo de trabajo: el inmueble abierto ocupa toda la pantalla, con barras de herramientas (se recuerda).
  const [trabajo, setTrabajo] = usePreferencia("inmuebles.trabajo", true);
  // En teléfono, colocar es tocar y confirmar: aquí queda el punto tocado hasta "Confirmar ubicación".
  const [pendiente, setPendiente] = useState<{ clase: "elemento" | "hallazgo"; tipo: TipoSimbolo; lngLat: LngLat } | null>(null);
  const [altoCajonVisible, setAltoCajonVisible] = useState(ALTO_CERRADO);
  // En teléfono, el mapa llena lo que queda de la pantalla hasta el cajón cerrado.
  const cajaMapa = useRef<HTMLDivElement>(null);
  const [altoMapaMovil, setAltoMapaMovil] = useState<number | null>(null);
  useEffect(() => {
    if (esAncho || (trabajo && selId)) return setAltoMapaMovil(null);
    const medir = () => {
      const el = cajaMapa.current;
      if (!el || !el.offsetParent) return;
      const arriba = el.getBoundingClientRect().top + window.scrollY;
      setAltoMapaMovil(Math.max(340, window.innerHeight - arriba - ALTO_CERRADO - 8));
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [esAncho, vista, selId, elementoSel, hallazgoSel, trabajo]);
  const [pestana, setPestana] = usePreferencia<SeccionExterior>("inmuebles.pestana", "datos");
  // Proyectos del panel (solo lectura) y filtro de la cartera por proyecto ("" = todos).
  const [proyectos, setProyectos] = useState<ProyectoPlano[] | null>(null);
  // Desde el paso 2 de un proyecto: ?proyecto= filtra la cartera solo en esta
  // visita (no cambia el filtro guardado) y ?inmueble= lo abre.
  const [params] = useSearchParams();
  const [filtroGuardado, setFiltroGuardado] = usePreferencia("inmuebles.proyecto", "");
  const [filtroVisita, setFiltroVisita] = useState<string | null>(() => params.get("proyecto"));
  const filtroProyecto = filtroVisita ?? filtroGuardado;
  const setFiltroProyecto = (f: string) => (filtroVisita !== null ? setFiltroVisita(f) : setFiltroGuardado(f));
  useEffect(() => {
    const i = params.get("inmueble");
    if (i) setSelId(i);
    // Solo al entrar con la liga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Copia en la base.
  const [nube, setNube] = useState<EstadoNube>("revisando");
  const [subiendo, setSubiendo] = useState(false);
  const [errorNube, setErrorNube] = useState<string | null>(null);
  const [ladoSel, setLadoSel] = useState<number | null>(null);
  const [recorrido, setRecorrido] = useState<VerticePredio[]>([]);
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [guardado, setGuardado] = useState<"ok" | "error">("ok");
  // Fondos de Esri y Google: aparecen solo si el despliegue tiene su llave (D-P10).
  const fondos = fondosDisponibles();
  const [fondo, setFondo] = useState<Fondo>(() => {
    try {
      const f = localStorage.getItem("stratec.plano.fondo") as Fondo | null;
      return f && fondos.some((x) => x.id === f) ? f : "osm";
    } catch {
      return "osm";
    }
  });
  const [avisoMapa, setAvisoMapa] = useState<string | null>(null);
  const mapa = useRef<MapaHandle>(null);

  const sel = datos.inmuebles.find((i) => i.id === selId) ?? null;
  const enTrabajo = !!sel && trabajo;
  // Diagnóstico del proyecto del inmueble: ahí se anexa la evidencia fotográfica.
  const proyectoSel = sel?.proyectoId ?? null;
  const [expediente, setExpediente] = useState<EstadoExpediente>({ estado: "sin_proyecto" });
  useEffect(() => {
    if (!proyectoSel) return setExpediente({ estado: "sin_proyecto" });
    let vivo = true;
    setExpediente({ estado: "buscando" });
    listarDiagnosticos(sb, { projectId: proyectoSel })
      .then((lista) => {
        if (!vivo) return;
        const d = diagnosticoParaEvidencia(lista);
        if (!d) return setExpediente({ estado: "sin_diagnostico" });
        setExpediente({
          estado: "listo",
          codigo: d.code,
          subir: async (archivo, personas, descripcion) =>
            (
              await subirEvidencia(sb, {
                projectId: d.project_id,
                assessmentId: d.id,
                file: archivo,
                evidence_type: "foto",
                description: descripcion,
                contains_personal_data: personas,
                captured_at: new Date(archivo.lastModified).toISOString(),
              })
            ).id,
        });
      })
      .catch(() => vivo && setExpediente({ estado: "error" }));
    return () => {
      vivo = false;
    };
  }, [proyectoSel]);
  // La app no debe hacer zoom del navegador al trabajar con los dedos sobre el mapa.
  useEffect(() => {
    if (!enTrabajo) return;
    document.body.classList.add("trabajo-activo");
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const antes = meta?.content ?? "";
    if (meta) meta.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
    return () => {
      document.body.classList.remove("trabajo-activo");
      if (meta) meta.content = antes;
    };
  }, [enTrabajo]);
  // En el mapa: los del proyecto elegido (y el que está abierto).
  const visibles = useMemo(
    () => (filtroProyecto ? datos.inmuebles.filter((i) => i.proyectoId === filtroProyecto || i.id === selId) : datos.inmuebles),
    [datos.inmuebles, filtroProyecto, selId],
  );
  // "Mi ubicación": sigue la posición del equipo y la pinta en el mapa (punto azul) mientras esté activa.
  const [seguirme, setSeguirme] = useState(false);
  const centrarEnGps = useRef(false);
  const gpsActivo = herramienta === "recorrido" || seguirme;
  const gps = useGps(gpsActivo);
  useEffect(() => {
    if (!seguirme || !gps.pos || !centrarEnGps.current) return;
    centrarEnGps.current = false;
    mapa.current?.volarA([gps.pos.lng, gps.pos.lat], 19);
  }, [seguirme, gps.pos]);
  useEffect(() => {
    if (seguirme && gps.error) setSeguirme(false);
  }, [seguirme, gps.error]);
  // Ubicación bloqueada: se abre la ayuda con el botón a la configuración del equipo.
  const [ayudaGps, setAyudaGps] = useState(false);
  useEffect(() => {
    if (gps.denegado) setAyudaGps(true);
  }, [gps.denegado]);

  const [vision, setVision] = useState<ModoVision>("dia");
  const cambiarFondo = (f: Fondo) => {
    setFondo(f);
    setAvisoMapa(null);
    try {
      localStorage.setItem("stratec.plano.fondo", f);
    } catch {
      /* sin almacenamiento */
    }
  };

  useEffect(() => {
    if (!avisoMapa) return;
    const t = setTimeout(() => setAvisoMapa(null), 6000);
    return () => clearTimeout(t);
  }, [avisoMapa]);

  // Guardar en el navegador (con una pequeña espera para no escribir en cada tecla).
  useEffect(() => {
    const t = setTimeout(() => setGuardado(guardar(datos) ? "ok" : "error"), 400);
    return () => clearTimeout(t);
  }, [datos]);

  // Clientes y proyectos existentes, solo lectura (Documento 04 §5.1).
  useEffect(() => {
    let vivo = true;
    supabase
      .from("clients")
      .select("id, name")
      .order("name")
      .then(({ data, error }) => {
        if (vivo) setClientes(error ? [] : ((data ?? []) as Cliente[]));
      });
    sb.from("projects")
      .select("id, code, name, client_id, sector_module, is_demo")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (vivo) setProyectos(error ? [] : ((data ?? []) as ProyectoPlano[]));
      });
    return () => {
      vivo = false;
    };
  }, []);

  // Base: ¿ya puede guardar planos? Si sí, trae los inmuebles de los proyectos que el usuario puede ver.
  useEffect(() => {
    let vivo = true;
    (async () => {
      const estado = await revisarNube(sb).catch((): EstadoNube => "sin_conexion");
      if (!vivo) return;
      if (estado === "lista") {
        try {
          const remotos = await cargarDeNube(sb);
          if (!vivo) return;
          setDatos((d) => ({ ...d, inmuebles: unirConNube(d.inmuebles, remotos) }));
        } catch (e) {
          if (vivo) setErrorNube(mensajeNube(e));
        }
      }
      setNube(estado);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  // Subir a la base lo que cambió (inmuebles con proyecto), con una espera para no subir en cada trazo.
  useEffect(() => {
    if (nube !== "lista" || !proyectos || subiendo) return;
    const pendiente = datos.inmuebles.find((i) => pendienteDeSubir(i) && proyectos.some((p) => p.id === i.proyectoId));
    if (!pendiente) return;
    const t = setTimeout(async () => {
      setSubiendo(true);
      try {
        const copia = await subirInmueble(sb, pendiente, proyectos.find((p) => p.id === pendiente.proyectoId)!);
        setDatos((d) => ({ ...d, inmuebles: d.inmuebles.map((i) => (i.id === pendiente.id ? { ...i, nube: { ...copia, subido: pendiente.actualizado } } : i)) }));
        setErrorNube(null);
      } catch (e) {
        setErrorNube(mensajeNube(e));
      } finally {
        setSubiendo(false);
      }
    }, errorNube ? 15000 : 1500);
    return () => clearTimeout(t);
  }, [datos.inmuebles, nube, proyectos, subiendo, errorNube]);

  // Historial del mapa para Ctrl+Z / Ctrl+Y (el croquis lleva el suyo).
  const historial = useRef(new HistorialCambios<Inmueble>());
  const datosRef = useRef(datos);
  datosRef.current = datos;
  const cambiar = useCallback(
    (f: (i: Inmueble) => Inmueble, registrar = true) => {
      if (!selId) return;
      setDatos((d) => {
        const previo = d.inmuebles.find((i) => i.id === selId);
        if (registrar && previo) historial.current.registrar(selId, previo);
        return { ...d, inmuebles: d.inmuebles.map((i) => (i.id === selId ? { ...f(i), actualizado: new Date().toISOString() } : i)) };
      });
    },
    [selId],
  );
  const restaurarVersion = useCallback((paso: "deshacer" | "rehacer") => {
    const actual = (id: string) => datosRef.current.inmuebles.find((i) => i.id === id);
    const v = paso === "deshacer" ? historial.current.deshacer(actual) : historial.current.rehacer(actual);
    if (!v) {
      toast(paso === "deshacer" ? "No hay cambios para deshacer." : "No hay cambios para rehacer.", { duration: 2000 });
      return;
    }
    setDatos((d) => ({ ...d, inmuebles: d.inmuebles.map((i) => (i.id === v.id ? v.valor : i)) }));
    setSelId(v.id);
  }, []);

  // Borrar el elemento seleccionado del mapa (papelera, Supr o Retroceso), con "Deshacer" unos segundos o Ctrl+Z.
  const borrarElemento = useCallback(
    (id: string) => {
      if (!sel) return;
      const indice = sel.elementos.findIndex((e) => e.id === id);
      if (indice < 0) return;
      const nombre = nombreEnMapa(sel, id) ?? SIMBOLOS[sel.elementos[indice].tipo]?.etiqueta ?? "elemento";
      cambiar((x) => ({ ...x, elementos: x.elementos.filter((e) => e.id !== id) }));
      setElementoSel(null);
      toast(`Se eliminó: ${nombre}`, {
        action: { label: "Deshacer", onClick: () => restaurarVersion("deshacer") },
        duration: 6000,
      });
    },
    [sel, cambiar, restaurarVersion],
  );
  const borrarHallazgo = useCallback(
    (id: string) => {
      if (!sel) return;
      const nombre = nombreEnMapa(sel, id) ?? "hallazgo";
      cambiar((x) => ({ ...x, hallazgos: (x.hallazgos ?? []).filter((h) => h.id !== id) }));
      setHallazgoSel(null);
      toast(`Se eliminó: ${nombre}`, {
        action: { label: "Deshacer", onClick: () => restaurarVersion("deshacer") },
        duration: 6000,
      });
    },
    [sel, cambiar, restaurarVersion],
  );
  // Botón rojo bajo el zoom (y Supr): elimina lo elegido en el mapa, siempre con confirmación.
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const idEliminar = elementoSel ?? hallazgoSel;
  const nombreEliminar = sel && idEliminar ? nombreEnMapa(sel, idEliminar) : null;
  const avisoEliminar = sel && idEliminar && tieneEvidencias(sel.elementos.find((e) => e.id === idEliminar) ?? sel.hallazgos?.find((h) => h.id === idEliminar))
    ? "Las fotos que ya se subieron como evidencia del diagnóstico se conservan en el expediente."
    : undefined;
  const controlEliminar = (
    <BotonEliminar
      variante="mapa"
      nombre={nombreEliminar}
      aviso={avisoEliminar}
      confirmando={confirmarEliminar}
      setConfirmando={setConfirmarEliminar}
      onEliminar={() => {
        setConfirmarEliminar(false);
        if (elementoSel) borrarElemento(elementoSel);
        else if (hallazgoSel) borrarHallazgo(hallazgoSel);
      }}
    />
  );
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (vista !== "mapa") return; // el croquis tiene su propio teclado
      const t = e.target as HTMLElement | null;
      // Esc deselecciona y cierra la ficha (sin mover el mapa), salvo dentro de un diálogo o menú abierto.
      if (e.key === "Escape" && (elementoSel || hallazgoSel || ladoSel !== null)) {
        if (t?.closest?.("[role=dialog],[role=alertdialog],[role=listbox],[role=menu]")) return;
        setElementoSel(null);
        setHallazgoSel(null);
        setLadoSel(null);
        if (!esAncho) setNivelCajon("cerrado");
        return;
      }
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if ((e.key === "Delete" || e.key === "Backspace") && (elementoSel || hallazgoSel)) {
        // Igual que el botón rojo bajo el zoom: siempre pide confirmación.
        e.preventDefault();
        setConfirmarEliminar(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        restaurarVersion(e.shiftKey ? "rehacer" : "deshacer");
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        restaurarVersion("rehacer");
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [vista, elementoSel, hallazgoSel, ladoSel, esAncho, setNivelCajon, restaurarVersion]);

  const elegirInmueble = useCallback(
    (id: string) => {
      const inm = datos.inmuebles.find((i) => i.id === id);
      if (!inm) return;
      setSelId(id);
      setElementoSel(null);
      setLadoSel(null);
      setHerramienta("navegar");
      setRecorrido([]);
      mapa.current?.volarInmueble(inm, true);
    },
    [datos.inmuebles],
  );

  const irACartera = () => {
    setSelId(null);
    setElementoSel(null);
    setLadoSel(null);
    setHerramienta("navegar");
    setVista("mapa");
    setTimeout(() => mapa.current?.volarCartera(), 50);
  };

  const cambiarHerramienta = (h: HerramientaMapa) => {
    if (h !== herramienta) setRecorrido([]);
    if (h === "medidas") {
      setInicioMedidas(sel?.ubicacion ? [sel.ubicacion.lng, sel.ubicacion.lat] : (mapa.current?.centro() ?? null));
      setTramos([{ largo: "", rumbo: "90" }]);
    }
    setVerticeSel(null);
    setHerramienta(h);
  };

  // Recuerda dónde estabas si la página se recarga (solo en esta pestaña).
  useEffect(() => {
    guardarSesion("sel", selId);
    guardarSesion("vista", vista);
  }, [selId, vista]);

  // ── Eventos del mapa ──
  const alClicMapa = (p: LngLat) => {
    if (!sel) return;
    if (herramienta === "ubicar") {
      cambiar((i) => ({ ...i, ubicacion: { lng: p[0], lat: p[1], fecha: new Date().toISOString() } }));
      setHerramienta("navegar");
    } else if (herramienta === "hallazgo") {
      if (colocarConConfirmacion(esAncho)) return setPendiente({ clase: "hallazgo", tipo: "riesgo_puntual", lngLat: p });
      ponerHallazgo(p);
    } else if (herramienta === "medidas") {
      setInicioMedidas(p);
    } else if (herramienta === "vertices") {
      setRecorrido((r) => [...r, { lng: p[0], lat: p[1], origen: "manual" }]);
    } else if (herramienta.startsWith("simbolo:")) {
      const tipo = herramienta.slice(8) as TipoSimbolo;
      // Una cámara cerca de una esquina del predio se pega a la esquina.
      const q = tipo === "camara" ? ajustarAEsquina(p, esquinasPredio) : p;
      if (colocarConConfirmacion(esAncho)) return setPendiente({ clase: "elemento", tipo, lngLat: q });
      ponerElemento(tipo, q);
    }
  };
  const esquinasPredio: LngLat[] = (sel?.perimetro ?? []).map((v) => [v.lng, v.lat]);
  const ponerHallazgo = (p: LngLat) => {
    const id = nuevoId("h");
    cambiar((i) => ({ ...i, hallazgos: [...(i.hallazgos ?? []), { id, titulo: "", fecha: new Date().toISOString(), lng: p[0], lat: p[1], fotos: [], estado: "propuesta" }] }));
    setHallazgoSel(id);
    setPendiente(null);
    setHerramienta("navegar");
  };
  const ponerElemento = (tipo: TipoSimbolo, p: LngLat) => {
    const id = nuevoId("x");
    cambiar((i) => ({ ...i, elementos: [...i.elementos, { id, tipo, lng: p[0], lat: p[1], ...(tipo === "camara" ? { camara: { ...CAMARA_INICIAL } } : {}) }] }));
    setElementoSel(id);
    setPendiente(null);
    setHerramienta("navegar");
  };
  const confirmarPendiente = () => {
    if (!pendiente) return;
    if (pendiente.clase === "hallazgo") ponerHallazgo(pendiente.lngLat);
    else ponerElemento(pendiente.tipo, pendiente.lngLat);
  };
  // Al cambiar de herramienta se descarta el punto sin confirmar.
  useEffect(() => setPendiente(null), [herramienta]);

  // Barra de herramientas del modo de trabajo.
  const alAccion = (a: AccionTrabajo) => {
    if (a === "navegar") cambiarHerramienta("navegar");
    else if (a === "camara") cambiarHerramienta("simbolo:camara");
    else if (a === "hallazgo") cambiarHerramienta("hallazgo");
    else if (a === "contorno") cambiarHerramienta((sel?.perimetro.length ?? 0) >= 3 ? "editar" : "vertices");
    else if (a === "elemento") {
      cambiarHerramienta("navegar");
      abrirPestana("elementos");
    } else if (a === "ubicacion") {
      if (!("geolocation" in navigator)) return setAvisoMapa("Este equipo o navegador no da la ubicación.");
      if (seguirme) {
        setSeguirme(false);
        return;
      }
      setAvisoMapa(null);
      centrarEnGps.current = true;
      setSeguirme(true);
      if (gps.pos) {
        centrarEnGps.current = false;
        mapa.current?.volarA([gps.pos.lng, gps.pos.lat], 19);
      }
    }
  };
  const alClicVacio = () => {
    setHallazgoSel(null);
    setLadoSel(null);
    if (!esAncho) setNivelCajon("cerrado");
  };
  // Desde la lista sobre el mapa: centra el mapa en el elemento y abre su ficha.
  const irAFila = (f: FilaLista) => {
    cambiarHerramienta("navegar");
    mapa.current?.volarA([f.lng, f.lat], 20.5);
    if (f.clase === "hallazgo") {
      setElementoSel(null);
      setHallazgoSel(f.id);
    } else {
      setHallazgoSel(null);
      setElementoSel(f.id);
    }
  };
  // Cambia entre los fondos disponibles (mapa de calles y satélite).
  const siguienteFondo = () => {
    const k = fondos.findIndex((f) => f.id === fondo);
    cambiarFondo(fondos[(k + 1) % fondos.length].id);
  };

  // ── Edición del predio con el dedo ──
  const moverVertice = (k: number, p: LngLat) =>
    cambiar((i) => ({ ...i, perimetro: i.perimetro.map((v, n) => (n === k ? { lng: p[0], lat: p[1], origen: "manual" as const } : v)) }));

  const insertarVertice = (k: number, p: LngLat) => {
    cambiar((i) => {
      const perimetro = [...i.perimetro];
      perimetro.splice(k, 0, { lng: p[0], lat: p[1], origen: "manual" });
      // El lado partido conserva su colindancia en las dos mitades.
      const cols = ajustarColindancias(i.colindancias, i.perimetro.length);
      cols.splice(k, 0, { ...(cols[k - 1] ?? {}) });
      return { ...i, perimetro, colindancias: cols };
    });
    setVerticeSel(k);
  };

  /** Agrega un vértice a la mitad del lado anterior (-1) o siguiente (1) del vértice k, y lo elige. */
  const agregarJunto = (k: number, lado: -1 | 1) => {
    const per = sel?.perimetro ?? [];
    const n = per.length;
    if (n < 2) return;
    const otro = per[(k + lado + n) % n];
    const p: LngLat = [(per[k].lng + otro.lng) / 2, (per[k].lat + otro.lat) / 2];
    // Antes del vértice 1 se agrega al final: es el mismo lugar y conserva la colindancia del último lado.
    insertarVertice(lado === 1 ? k + 1 : k === 0 ? n : k, p);
  };

  const borrarVertice = (k: number) => {
    cambiar((i) => {
      if (i.perimetro.length <= 3) return i;
      const cols = ajustarColindancias(i.colindancias, i.perimetro.length);
      cols.splice(k, 1);
      return { ...i, perimetro: i.perimetro.filter((_, n) => n !== k), colindancias: cols };
    });
    setVerticeSel(null);
  };

  const alRutaDibujada = (coords: LngLat[]) => {
    if (coords.length >= 2) cambiar((i) => ({ ...i, rutas: [...i.rutas, { id: nuevoId("r"), coords }] }));
    setHerramienta("navegar");
  };

  // ── GPS ──
  const ubicarConGps = async () => {
    try {
      // Si ya se sabe que está bloqueada, ir directo a la ayuda.
      const estado = await navigator.permissions?.query({ name: "geolocation" }).catch(() => null);
      if (estado?.state === "denied") {
        setAyudaGps(true);
        return;
      }
      const p = await gps.pedirUna();
      cambiar((i) => ({ ...i, ubicacion: { lng: p.lng, lat: p.lat, precision: p.precision, fecha: p.fecha } }));
      mapa.current?.volarA([p.lng, p.lat], 18.5);
    } catch {
      /* el error se muestra en el panel */
    }
  };

  // Supr o Retroceso borran el vértice elegido del predio.
  useEffect(() => {
    if ((herramienta !== "editar" && herramienta !== "navegar") || verticeSel === null) return;
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      e.preventDefault();
      if ((sel?.perimetro.length ?? 0) > 3) borrarVertice(verticeSel);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  const marcarVertice = () => {
    if (!gps.pos) return;
    setRecorrido((r) => [...r, { lng: gps.pos!.lng, lat: gps.pos!.lat, precision: gps.pos!.precision, origen: "gps" }]);
  };

  const cerrarRecorrido = () => {
    if (recorrido.length < 3) return;
    const vs = recorrido;
    const porGps = herramienta === "recorrido";
    cambiar((i) => ({
      ...i,
      perimetro: vs,
      metodo: porGps ? "gps_campo" : i.metodo === "gps_campo" ? "levantamiento_campo" : i.metodo,
      colindancias: colindanciasPorOrientacion(i, vs.map((v) => [v.lng, v.lat])),
    }));
    setRecorrido([]);
    setHerramienta("navegar");
  };

  // Durante el recorrido, el mapa sigue al consultor.
  useEffect(() => {
    if (herramienta === "recorrido" && gps.pos) mapa.current?.volarA([gps.pos.lng, gps.pos.lat], 19);
    // Solo al recibir la primera lectura de cada recorrido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [herramienta, !!gps.pos]);

  // ── Elementos que crea el usuario ──
  const crearPersonal = (p: Omit<SimboloPersonal, "id">) => {
    const nuevo: SimboloPersonal = { ...p, id: nuevoId("p") };
    const catalogo = [...(datos.catalogo ?? []), nuevo];
    registrarPersonalizados(catalogo);
    setDatos((d) => ({ ...d, catalogo }));
    setHerramienta(`simbolo:personal:${nuevo.id}` as HerramientaMapa);
  };
  // Cambia un elemento propio: nombre, icono, color o apartado (al arrastrarlo a otro apartado).
  const editarPersonal = (id: string, cambios: Partial<Omit<SimboloPersonal, "id">>) => {
    const catalogo = (datos.catalogo ?? []).map((p) => (p.id === id ? { ...p, ...cambios } : p));
    registrarPersonalizados(catalogo);
    setDatos((d) => ({ ...d, catalogo }));
  };

  // ── Inmuebles ──
  const agregarInmueble = (proyectoId: string | null = filtroProyecto || null) => {
    const pr = proyectos?.find((x) => x.id === proyectoId);
    const inm = nuevoInmueble(
      mapa.current?.centro() ?? [-99.2342, 18.9186],
      pr ? { id: pr.id, nombre: nombreProyecto(pr), clienteId: pr.client_id, clienteNombre: clientes?.find((c) => c.id === pr.client_id)?.name } : undefined,
    );
    setDatos((d) => ({ ...d, inmuebles: [...d.inmuebles, inm] }));
    setSelId(inm.id);
    setVista("mapa");
    setHerramienta("navegar");
    setPestana("datos");
    setVerLateral(true);
  };

  const borrarInmueble = async () => {
    if (!sel) return;
    const enBase = !!sel.nube;
    if (!window.confirm(`¿Borrar “${sel.nombre}”?${enBase ? " También se borra de la base de datos." : ""} No se puede deshacer.`)) return;
    if (enBase) {
      try {
        await borrarDeNube(sb, sel);
      } catch (e) {
        toast.error(mensajeNube(e));
        return;
      }
    }
    setDatos((d) => ({ ...d, inmuebles: d.inmuebles.filter((i) => i.id !== sel.id) }));
    irACartera();
  };

  const cargarEjemplos = () => {
    const ejemplos = datosIniciales().inmuebles;
    setDatos((d) => ({ ...d, inmuebles: [...d.inmuebles, ...ejemplos] }));
    toast(`Se agregaron ${ejemplos.length} inmuebles de ejemplo. Bórralos cuando ya no los necesites.`);
  };

  // Al elegir algo en el mapa, el panel muestra su pestaña.
  const abrirPestana = useCallback((s: SeccionExterior) => {
    setPestana(s);
    setVerLateral(true);
    // En teléfono, si el cajón estaba cerrado, sube a la mitad para que se vea la sección.
    setNivelCajon((n) => (n === "cerrado" ? "medio" : n));
  }, [setPestana, setVerLateral, setNivelCajon]);
  useEffect(() => {
    if (elementoSel) abrirPestana("elementos");
  }, [elementoSel, abrirPestana]);
  useEffect(() => {
    if (ladoSel !== null) abrirPestana("colindancias");
  }, [ladoSel, abrirPestana]);
  useEffect(() => {
    if (hallazgoSel) abrirPestana("hallazgos");
  }, [hallazgoSel, abrirPestana]);
  // En teléfono, al elegir algo la hoja inferior sube: si lo tapa, el mapa se corre para que siga
  // a la vista y se pueda volver a tocar (para deseleccionarlo). Al deseleccionar el mapa no se mueve.
  const altoTapado = useRef(0);
  altoTapado.current = altoCajonVisible + (enTrabajo ? 72 : 0);
  useEffect(() => {
    if (esAncho || (!elementoSel && !hallazgoSel)) return;
    const t = setTimeout(() => {
      const inm = datos.inmuebles.find((i) => i.id === selId);
      const el = inm?.elementos.find((e) => e.id === elementoSel);
      const h = inm?.hallazgos?.find((x) => x.id === hallazgoSel);
      const p: LngLat | null = el ? [el.lng, el.lat] : h && h.lng !== undefined && h.lat !== undefined ? [h.lng, h.lat] : null;
      if (p) mapa.current?.mostrarPunto(p, altoTapado.current);
    }, 380);
    return () => clearTimeout(t);
    // Solo al cambiar lo elegido, no al editarlo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elementoSel, hallazgoSel, esAncho]);

  const pestanasExt = SECCIONES_EXTERIOR.map((s) => ({
    ...s,
    cuenta: !sel ? 0 : s.id === "elementos" ? sel.elementos.length + sel.rutas.length : s.id === "hallazgos" ? (sel.hallazgos ?? []).length : 0,
  }));

  // Estado del guardado, para la barra.
  const estadoGuardado: { icono: typeof Cloud; texto: string; detalle: string; alerta?: boolean } =
    guardado === "error"
      ? { icono: CloudOff, texto: "No se pudo guardar", detalle: "El navegador no permite guardar. Revisa que no esté en modo privado.", alerta: true }
      : !sel
        ? nube === "lista"
          ? { icono: Cloud, texto: "Base conectada", detalle: "Los inmuebles con proyecto se guardan en la base de datos." }
          : { icono: HardDrive, texto: "En este equipo", detalle: TEXTO_SOLO_EQUIPO }
        : !sel.proyectoId
          ? { icono: HardDrive, texto: "En este equipo", detalle: "Este inmueble no tiene proyecto: se guarda solo en este navegador. Elige su proyecto en la pestaña Datos para guardarlo en la base." }
          : nube !== "lista"
            ? { icono: HardDrive, texto: "En este equipo", detalle: TEXTO_SOLO_EQUIPO }
            : errorNube
              ? { icono: CloudOff, texto: "Sin guardar en la base", detalle: `${errorNube} Se reintenta solo; mientras, queda en este navegador.`, alerta: true }
              : pendienteDeSubir(sel) || subiendo
                ? { icono: Loader2, texto: "Guardando…", detalle: "Subiendo los cambios a la base de datos." }
                : { icono: Cloud, texto: "Guardado en la base", detalle: "Este inmueble está en la base de datos: lo ves desde cualquier equipo." };

  const cambiarCroquis = useCallback((c: Croquis) => cambiar((i) => ({ ...i, croquis: c }), false), [cambiar]);
  const predio = useMemo(() => (sel ? predioLocal(sel) : undefined), [sel]);
  const elSel = sel?.elementos.find((e) => e.id === elementoSel);

  const migas = (
    <nav aria-label="Navegación del mapa" className="flex flex-wrap items-center gap-1 text-[13px]">
      <button type="button" onClick={irACartera} className={`rounded px-1.5 py-1 ${sel ? "text-pn-navy hover:bg-pn-calido" : "font-semibold text-pn-texto"}`}>
        Cartera
      </button>
      {sel && (
        <>
          <ChevronRight className="h-3.5 w-3.5 text-pn-sub" />
          <button type="button" onClick={() => { setVista("mapa"); setTimeout(() => mapa.current?.volarMunicipio(sel), 50); }} className="rounded px-1.5 py-1 text-pn-navy hover:bg-pn-calido">
            {sel.municipio || "Municipio"}
          </button>
          <ChevronRight className="h-3.5 w-3.5 text-pn-sub" />
          <button type="button" onClick={() => { setVista("mapa"); setElementoSel(null); setTimeout(() => mapa.current?.volarInmueble(sel), 50); }} className={`rounded px-1.5 py-1 ${elSel ? "text-pn-navy hover:bg-pn-calido" : "font-semibold text-pn-texto"}`}>
            {sel.nombre}
          </button>
          {elSel && vista === "mapa" && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-pn-sub" />
              <button type="button" onClick={() => mapa.current?.volarA([elSel.lng, elSel.lat], 20.5)} className="rounded px-1.5 py-1 font-semibold text-pn-texto">
                {SIMBOLOS[elSel.tipo].etiqueta}
              </button>
            </>
          )}
        </>
      )}
    </nav>
  );

  const chipGuardado = (
    <span
      role="status"
      title={estadoGuardado.detalle}
      className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-medium ${estadoGuardado.alerta ? "border-[#F3C98B] bg-[#FFF7E8] text-[#7A4B00]" : "border-pn-borde bg-white text-pn-sub"}`}
    >
      <estadoGuardado.icono className={`h-3 w-3 ${estadoGuardado.icono === Loader2 ? "animate-spin" : ""}`} aria-hidden /> <span className={enTrabajo ? "hidden sm:inline" : ""}>{estadoGuardado.texto}</span>
    </span>
  );
  const selectorVista = (compacto: boolean) => (
    <div className="flex rounded-md border border-pn-borde bg-white p-0.5" role="tablist" aria-label="Vista">
      {([["mapa", "Exterior (mapa)", "Exterior", MapaIcono], ["croquis", "Croquis interior", "Interior", PencilRuler]] as const).map(([v, t, corto, Icono]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={vista === v}
          aria-label={compacto ? t : undefined}
          onClick={() => setVista(v)}
          className={`flex min-h-[40px] items-center gap-1.5 rounded px-2.5 py-2 text-[13px] font-medium sm:px-3 ${vista === v ? "bg-pn-navy text-white" : "text-pn-texto hover:bg-pn-calido"}`}
        >
          <Icono className="h-4 w-4" /> {compacto ? <span className="hidden sm:inline">{corto}</span> : t}
        </button>
      ))}
    </div>
  );
  const botonBarra = "flex h-10 min-w-[40px] items-center justify-center gap-1.5 rounded-md border border-pn-borde bg-white px-2.5 text-[13px] font-medium text-pn-texto hover:bg-pn-calido";
  const fondoActual = fondos.find((f) => f.id === fondo);

  return (
    <ExpedienteContexto.Provider value={expediente}>
    <div className={enTrabajo ? "modo-trabajo fixed inset-0 z-40 flex flex-col gap-2 bg-[#EEF1F4] p-2" : "flex flex-col gap-3"}>
      {enTrabajo && sel && (
        <div className="flex shrink-0 items-center gap-1.5 rounded-lg border border-pn-borde bg-white p-1.5 shadow-sm">
          <button type="button" onClick={() => setTrabajo(false)} aria-label="Salir de pantalla completa" title="Salir de pantalla completa" className={botonBarra}>
            <Minimize2 className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1 px-1">
            <div className="truncate text-[13.5px] font-semibold leading-tight text-pn-texto">{sel.nombre}</div>
            <div className="truncate text-[11.5px] leading-tight text-pn-sub">{[sel.municipio, vista === "mapa" ? "Exterior" : "Croquis interior"].filter(Boolean).join(" · ")}</div>
          </div>
          {/* En teléfono el estado del guardado solo sale si hay un problema, para dejar lugar al nombre. */}
          <div className={estadoGuardado.alerta ? "" : "hidden sm:block"}>{chipGuardado}</div>
          {selectorVista(true)}
          {vista === "mapa" && fondos.length > 1 && (
            <button type="button" onClick={siguienteFondo} aria-label={`Capas: ${fondoActual?.etiqueta ?? "Mapa"}`} title="Cambiar entre mapa y satélite" className={botonBarra}>
              <Layers className="h-4 w-4" /> <span className="hidden sm:inline">{fondoActual?.etiqueta ?? "Mapa"}</span>
            </button>
          )}
          <button type="button" onClick={() => restaurarVersion("deshacer")} aria-label="Deshacer" title="Deshacer (Ctrl+Z)" className={botonBarra}>
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setDocAbierto(true)} aria-label="Documento" title="Documento del plano" className={botonBarra}>
            <FileText className="h-4 w-4" /> <span className="hidden md:inline">Documento</span>
          </button>
        </div>
      )}
      <div className={enTrabajo ? "hidden" : "flex flex-wrap items-center justify-between gap-2"}>
        <div className="flex flex-wrap items-center gap-2">
          <VolverAlProyecto className="mr-2" />
          <button
            type="button"
            onClick={() => (vista === "mapa" && window.matchMedia("(min-width: 1024px)").matches ? setVerLista((v) => !v) : setListaAbierta(true))}
            aria-pressed={vista === "mapa" ? verLista : undefined}
            title={vista === "mapa" ? (verLista ? "Ocultar la lista de inmuebles" : "Mostrar la lista de inmuebles") : undefined}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-2 text-[13px] font-medium transition-colors ${vista === "mapa" && verLista ? "lg:border-pn-navy lg:bg-pn-calido" : ""} border-pn-borde bg-white text-pn-texto hover:bg-pn-calido`}
          >
            <Building2 className="h-4 w-4" />
            Inmuebles ({datos.inmuebles.length})
          </button>
          {migas}
          {chipGuardado}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sel && (<>
          <button type="button" onClick={() => setTrabajo(true)} className="flex items-center gap-1.5 rounded-md border border-pn-navy bg-pn-navy px-3 py-2 text-[13px] font-medium text-white hover:opacity-90">
            <Maximize2 className="h-4 w-4" /> Pantalla completa
          </button>
          <button type="button" onClick={() => setDocAbierto(true)} className="flex items-center gap-1.5 rounded-md border border-pn-borde bg-white px-3 py-2 text-[13px] font-medium text-pn-texto hover:bg-pn-calido">
            <FileText className="h-4 w-4" /> Documento
          </button>
          {selectorVista(false)}
          </>)}
        </div>
      </div>

      {/* Documento del plano: mismo diseño que la propuesta económica */}
      <Dialog open={docAbierto} onOpenChange={(v) => !generando && setDocAbierto(v)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[15px]">Documento del plano</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-[13px]">
            <p className="text-pn-sub">
              Arma el PDF con la lámina exterior (OpenStreetMap), el croquis de cada nivel, colindancias, inventario, hallazgos y fotos. Las fotos marcadas con personas o placas no se incluyen.
            </p>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-[12px] font-medium text-pn-sub">¿Para qué documento?</legend>
              {(Object.keys(TIPO_DOCUMENTO_ETIQUETA) as TipoDocumentoPlano[]).map((t) => (
                <label key={t} className={`flex cursor-pointer items-start gap-2 rounded-md border p-2.5 ${tipoDoc === t ? "border-pn-navy bg-pn-calido" : "border-pn-borde"}`}>
                  <input type="radio" name="tipo-doc" checked={tipoDoc === t} onChange={() => setTipoDoc(t)} className="mt-0.5" />
                  <span>
                    <span className="block font-medium text-pn-texto">{TIPO_DOCUMENTO_ETIQUETA[t]}</span>
                    <span className="block text-[12px] text-pn-sub">
                      {t === "diagnostico" ? "Incluye cámaras, accesos y puntos ciegos (confidencial, solo para el cliente)." : "Sin elementos de seguridad sensibles: va a Protección Civil."}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="grid grid-cols-2 gap-2">
              <label>
                <span className="mb-1 block text-[12px] font-medium text-pn-sub">Elaboró</span>
                <input value={firmas.elaboro} onChange={(e) => setFirmas((f) => ({ ...f, elaboro: e.target.value }))} placeholder="Nombre y cargo" className="w-full rounded-md border border-pn-borde px-2.5 py-2" />
              </label>
              <label>
                <span className="mb-1 block text-[12px] font-medium text-pn-sub">Revisó</span>
                <input value={firmas.reviso} onChange={(e) => setFirmas((f) => ({ ...f, reviso: e.target.value }))} placeholder="Nombre y cargo" className="w-full rounded-md border border-pn-borde px-2.5 py-2" />
              </label>
            </div>
            {errorDoc && <p className="text-[12.5px] text-pn-alerta">{errorDoc}</p>}
            <button type="button" onClick={() => void generarDocumento()} disabled={generando} className="flex items-center justify-center gap-2 rounded-md bg-pn-navy px-4 py-2.5 font-medium text-white disabled:opacity-60">
              {generando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              {generando ? "Armando el documento…" : "Ver documento"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <AyudaUbicacionDialog
        abierto={ayudaGps}
        cerrar={() => setAyudaGps(false)}
        reintentar={() => (herramienta === "recorrido" ? cambiarHerramienta("navegar") : void ubicarConGps())}
      />
      <PdfPreviewDialog preview={vistaPdf} onClose={() => { if (vistaPdf) URL.revokeObjectURL(vistaPdf.url); setVistaPdf(null); }} />

      <Sheet open={listaAbierta} onOpenChange={setListaAbierta}>
        <SheetContent side="left" className="w-[300px] overflow-y-auto p-3">
          <SheetTitle className="mb-2 text-[14px]">Inmuebles registrados</SheetTitle>
          <ListaInmuebles
            datos={datos}
            proyectos={proyectos}
            selId={selId}
            elegir={(id) => {
              setListaAbierta(false);
              setVista("mapa");
              elegirInmueble(id);
            }}
            agregar={(pid) => {
              setListaAbierta(false);
              agregarInmueble(pid);
            }}
          />
        </SheetContent>
      </Sheet>

      {/* En teléfono, las pestañas van en una fila con nombre; en computadora, en la columna junto al panel. */}

      <div className={vista !== "mapa" ? "hidden" : enTrabajo ? "flex min-h-0 flex-1 flex-col gap-2 lg:flex-row" : "flex flex-col gap-3 lg:flex-row"}>
        <aside
          aria-label="Inmuebles registrados"
          aria-hidden={!verLista || undefined}
          ref={(el) => el && (verLista ? el.removeAttribute("inert") : el.setAttribute("inert", ""))}
          className={`${enTrabajo ? "!hidden" : ""} hidden shrink-0 rounded-md bg-white transition-[width,opacity,margin] duration-300 ease-out motion-reduce:transition-none lg:block lg:h-[calc(100dvh-230px)] ${
            verLista ? "w-56 overflow-y-auto border border-pn-borde opacity-100" : "-mr-3 w-0 overflow-hidden border-0 opacity-0"
          }`}
        >
          <div className="w-56 p-2">
            <div className="flex items-center justify-between gap-2 px-1.5 pb-1.5 pt-1">
              <h3 className="text-[12px] font-semibold uppercase tracking-wide text-pn-sub">Inmuebles registrados</h3>
              <BotonPanel direccion="izquierda" etiqueta="Ocultar la lista de inmuebles" onClick={() => setVerLista(false)} />
            </div>
            <ListaInmuebles datos={datos} proyectos={proyectos} selId={selId} elegir={elegirInmueble} agregar={agregarInmueble} compacta />
          </div>
        </aside>
        <div
          ref={cajaMapa}
          style={enTrabajo ? (esAncho ? undefined : { marginBottom: ALTO_CERRADO - 4 }) : altoMapaMovil ? { height: altoMapaMovil } : undefined}
          className={`relative w-full overflow-hidden rounded-md border border-pn-borde lg:w-auto lg:min-w-0 lg:flex-1 ${enTrabajo ? "min-h-0 flex-1 lg:h-full" : "h-[58vh] min-h-[340px] lg:h-[calc(100dvh-230px)]"}`}>
          {!verLista && !enTrabajo && (
            <BotonPanel direccion="derecha" etiqueta="Mostrar la lista de inmuebles" onClick={() => setVerLista(true)} className="absolute left-2 top-1/2 z-10 hidden -translate-y-1/2 lg:flex" />
          )}
          <MapaInmuebles
            ref={mapa}
            inmuebles={visibles}
            sel={sel}
            herramienta={herramienta}
            elementoSel={elementoSel}
            ladoSel={ladoSel}
            gps={gpsActivo ? gps.pos : null}
            recorrido={herramienta === "medidas" ? verticesMedidas.map(([lng, lat]) => ({ lng, lat, origen: "manual" as const })) : recorrido}
            verSituacion={verSituacion}
            fondo={fondo}
            vision={vision}
            onErrorFondo={(m) => {
              setAvisoMapa(m);
              setFondo("osm");
            }}
            onArrastrando={setArrastrandoElemento}
            onElegirInmueble={elegirInmueble}
            onClicMapa={alClicMapa}
            verticeSel={verticeSel}
            onMoverVertice={moverVertice}
            onInsertarVertice={insertarVertice}
            onElegirVertice={setVerticeSel}
            onRutaDibujada={alRutaDibujada}
            onElegirElemento={setElementoSel}
            onMoverElemento={(id, p) =>
              cambiar((i) => ({
                ...i,
                elementos: i.elementos.map((e) => {
                  if (e.id !== id) return e;
                  const q = e.tipo === "camara" ? ajustarAEsquina(p, esquinasPredio) : p;
                  return { ...e, lng: q[0], lat: q[1] };
                }),
              }))
            }
            onClicVacio={alClicVacio}
            pendiente={pendiente}
            onCamara={(id, c) => cambiar((i) => ({ ...i, elementos: i.elementos.map((e) => (e.id === id && e.camara ? { ...e, camara: { ...e.camara, ...c } } : e)) }))}
            onElegirLado={(i) => setLadoSel((l) => (l === i ? null : i))}
            hallazgoSel={hallazgoSel}
            onElegirHallazgo={setHallazgoSel}
            controlExtra={controlEliminar}
          />

          {/* Fondo: mapa de calles (OpenStreetMap) o satélite (Esri, solo en pantalla) */}
          {sel && !enTrabajo && <ListaElementosMapa inm={sel} onElegir={irAFila} className="!absolute left-2 top-2 z-20" />}
          <div className={`absolute z-20 flex flex-wrap items-start gap-1 ${enTrabajo ? "left-2 top-2" : "bottom-9 left-2"}`}>
          {sel && enTrabajo && <ListaElementosMapa inm={sel} onElegir={irAFila} />}
          {sel?.elementos.some((e) => e.camara) && (
            <button
              type="button"
              onClick={() => setVision((v) => (v === "dia" ? "noche" : "dia"))}
              aria-pressed={vision === "noche"}
              title={vision === "dia" ? "Ver las cámaras de noche (alcance del infrarrojo)" : "Ver las cámaras de día"}
              className={`flex items-center gap-1 rounded-md border border-pn-borde px-2.5 py-1.5 text-[12px] font-medium shadow-sm ${vision === "noche" ? "bg-pn-navy text-white" : "bg-white text-pn-texto"}`}
            >
              {vision === "dia" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />} {vision === "dia" ? "Día" : "Noche"}
            </button>
          )}
          {fondos.length > 1 && !enTrabajo && (
            <div className="flex flex-wrap rounded-md border border-pn-borde bg-white p-0.5 shadow-sm" role="group" aria-label="Fondo del mapa">
              {fondos.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={fondo === f.id}
                  onClick={() => cambiarFondo(f.id)}
                  className={`rounded px-2.5 py-1.5 text-[12px] font-medium ${fondo === f.id ? "bg-pn-navy text-white" : "text-pn-texto hover:bg-pn-calido"}`}
                >
                  {f.etiqueta}
                </button>
              ))}
            </div>
          )}
          </div>
          {/* Mi ubicación: mientras busca la señal */}
          {seguirme && !gps.pos && herramienta !== "recorrido" && !avisoMapa && (
            <div role="status" className="absolute left-2 right-2 top-14 z-20 rounded-md bg-pn-navy px-3 py-2 text-[12.5px] text-white shadow sm:right-auto sm:max-w-sm">
              Buscando tu ubicación… Si el navegador pregunta, toca «Permitir».
            </div>
          )}
          {!seguirme && herramienta !== "recorrido" && gps.error && !gps.denegado && !avisoMapa && (
            <div role="status" className="absolute left-2 right-2 top-14 z-20 rounded-md bg-pn-navy px-3 py-2 text-[12.5px] text-white shadow sm:right-auto sm:max-w-sm">
              {gps.error}
            </div>
          )}
          {avisoMapa && (
            <div role="status" className={`absolute left-2 right-2 z-20 rounded-md bg-pn-navy px-3 py-2 text-[12.5px] text-white shadow sm:right-auto sm:max-w-sm ${enTrabajo ? "top-14" : "bottom-20"}`}>
              {avisoMapa}
            </div>
          )}

          {/* Herramientas del modo de trabajo: columna a la izquierda en computadora */}
          {enTrabajo && esAncho && (
            <BarraTrabajo herramienta={herramienta} vertical ubicacionActiva={seguirme} onAccion={alAccion} className="absolute left-2 top-1/2 z-10 -translate-y-1/2" />
          )}

          {/* Teléfono: el punto tocado espera "Confirmar ubicación" */}
          {pendiente && (
            <div className="absolute inset-x-2 bottom-2 z-20 flex items-center gap-2 rounded-xl border border-pn-borde bg-white p-2 shadow-lg">
              <button type="button" onClick={() => setPendiente(null)} className="h-11 flex-1 rounded-lg border border-pn-borde text-[14px] font-medium text-pn-texto">
                Cancelar
              </button>
              <button type="button" onClick={confirmarPendiente} className="flex h-11 flex-[2] items-center justify-center gap-1.5 rounded-lg bg-[#287A59] text-[14px] font-semibold text-white">
                <Check className="h-4 w-4" /> Confirmar ubicación
              </button>
            </div>
          )}

          {/* Ayuda de la herramienta activa */}
          {(AYUDA_MAPA[herramienta] || herramienta.startsWith("simbolo:")) && (
            <div className="absolute left-2 right-12 top-2 z-20 flex items-start justify-between gap-2 rounded-md bg-pn-navy/95 px-3 py-2 text-[13px] text-white shadow sm:right-auto sm:max-w-md">
              <span>
                {pendiente
                  ? "Revisa el punto. Toca otro lugar para moverlo o confirma."
                  : herramienta.startsWith("simbolo:")
                    ? `Toca el mapa donde va: ${SIMBOLOS[herramienta.slice(8) as TipoSimbolo].etiqueta.toLowerCase()}.${herramienta === "simbolo:camara" ? " Cerca de una esquina se pega a ella." : ""}`
                    : AYUDA_MAPA[herramienta]}
              </span>
              <button type="button" onClick={() => setHerramienta("navegar")} className="shrink-0 rounded bg-white/15 px-2 py-0.5 text-[12px]">
                {herramienta === "editar" ? "Listo" : "Cancelar"}
              </button>
            </div>
          )}

          {/* Predio por medidas: cada lado con su largo y su rumbo (del plano del cliente o de cinta/distanciómetro) */}
          {herramienta === "medidas" && (
            <div className="absolute inset-x-2 bottom-8 max-h-[70%] overflow-y-auto rounded-lg border border-pn-borde bg-white/95 p-3 shadow-lg sm:left-auto sm:w-[380px]">
              <div className="mb-1 text-[13px] font-semibold text-pn-texto">Predio por medidas</div>
              <p className="mb-2 text-[12px] text-pn-sub">Toca el mapa para mover el punto de inicio (esquina 1). Cada lado: largo y hacia dónde va. El último lado se cierra solo.</p>
              <ol className="flex flex-col gap-1.5">
                {tramos.map((t, k) => (
                  <li key={k} className="flex items-center gap-1.5">
                    <span className="w-12 shrink-0 text-[12px] text-pn-sub">Lado {k + 1}</span>
                    <input
                      inputMode="decimal"
                      value={t.largo}
                      onChange={(e) => setTramos((ts) => ts.map((x, n) => (n === k ? { ...x, largo: e.target.value } : x)))}
                      placeholder="m"
                      aria-label={`Largo del lado ${k + 1} en metros`}
                      className="w-20 rounded-md border border-pn-borde px-2 py-1.5 text-[14px]"
                    />
                    <select
                      value={t.rumbo}
                      onChange={(e) => setTramos((ts) => ts.map((x, n) => (n === k ? { ...x, rumbo: e.target.value } : x)))}
                      aria-label={`Hacia dónde va el lado ${k + 1}`}
                      className="min-w-0 flex-1 rounded-md border border-pn-borde px-2 py-1.5 text-[13px]"
                    >
                      {ORIENTACIONES.map((o, n) => (
                        <option key={o} value={String(n * 45)}>Hacia el {ORIENTACION_ETIQUETA[o].toLowerCase()} ({n * 45}°)</option>
                      ))}
                      {!ORIENTACIONES.some((_, n) => String(n * 45) === t.rumbo) && <option value={t.rumbo}>{t.rumbo}°</option>}
                    </select>
                    <input
                      inputMode="numeric"
                      value={t.rumbo}
                      onChange={(e) => setTramos((ts) => ts.map((x, n) => (n === k ? { ...x, rumbo: e.target.value.replace(/[^0-9.]/g, "") } : x)))}
                      aria-label={`Rumbo exacto del lado ${k + 1} en grados`}
                      className="w-14 rounded-md border border-pn-borde px-1.5 py-1.5 text-[13px]"
                    />
                  </li>
                ))}
              </ol>
              {verticesMedidas.length >= 3 && (
                <p className="mt-1.5 text-[12px] text-pn-sub">Cierre: {fmtM(distancia(verticesMedidas[verticesMedidas.length - 1], verticesMedidas[0]))} hasta la esquina 1.</p>
              )}
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                <button type="button" onClick={() => setTramos((ts) => [...ts, { largo: "", rumbo: String(((Number(ts[ts.length - 1]?.rumbo) || 0) + 90) % 360) }])} className="rounded-md border border-pn-borde py-2 text-[12.5px]">
                  + Lado
                </button>
                <button type="button" onClick={() => setTramos((ts) => (ts.length > 1 ? ts.slice(0, -1) : ts))} className="rounded-md border border-pn-borde py-2 text-[12.5px]">
                  Quitar lado
                </button>
                <button
                  type="button"
                  disabled={verticesMedidas.length < 3}
                  onClick={() => {
                    const vs = verticesMedidas.map(([lng, lat]) => ({ lng, lat, origen: "manual" as const }));
                    cambiar((i) => ({ ...i, perimetro: vs, metodo: "plano_cliente", colindancias: colindanciasPorOrientacion(i, verticesMedidas) }));
                    setHerramienta("navegar");
                  }}
                  className="rounded-md bg-[#287A59] py-2 text-[12.5px] font-medium text-white disabled:opacity-50"
                >
                  Cerrar predio
                </button>
              </div>
            </div>
          )}

          {/* Trazo a mano: los vértices se ponen tocando el mapa */}
          {herramienta === "vertices" && (
            <div className="absolute inset-x-2 bottom-8 rounded-lg border border-pn-borde bg-white/95 p-3 shadow-lg sm:left-auto sm:w-[340px]">
              <div className="mb-2 text-[13px] font-semibold text-pn-texto">Vértices a mano · {recorrido.length}</div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setRecorrido((r) => r.slice(0, -1))} disabled={!recorrido.length} className="rounded-md border border-pn-borde py-2.5 text-[13px] disabled:opacity-50">
                  Quitar el último
                </button>
                <button type="button" onClick={cerrarRecorrido} disabled={recorrido.length < 3} className="rounded-md bg-[#287A59] py-2.5 text-[13px] font-medium text-white disabled:opacity-50">
                  Cerrar predio
                </button>
              </div>
            </div>
          )}

          {/* Edición: borrar el vértice elegido */}
          {herramienta === "editar" && verticeSel !== null && sel && (
            <div className="absolute inset-x-2 bottom-16 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-pn-borde bg-white/95 p-3 shadow-lg sm:left-auto sm:w-[340px] sm:max-w-[calc(100%-1rem)]">
              <span className="text-[13px] font-semibold text-pn-texto">
                Vértice {verticeSel + 1} <span className="font-normal text-pn-sub">· Supr lo borra</span>
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => agregarJunto(verticeSel, -1)}
                  title="Agrega un vértice a la mitad del lado anterior"
                  className="flex items-center gap-1 rounded-md border border-pn-borde px-2 py-1.5 text-[12.5px] hover:bg-pn-calido"
                >
                  <Plus className="h-3.5 w-3.5" /> Antes
                </button>
                <button
                  type="button"
                  onClick={() => agregarJunto(verticeSel, 1)}
                  title="Agrega un vértice a la mitad del lado siguiente"
                  className="flex items-center gap-1 rounded-md border border-pn-borde px-2 py-1.5 text-[12.5px] hover:bg-pn-calido"
                >
                  <Plus className="h-3.5 w-3.5" /> Después
                </button>
              <BotonBorrar
                etiqueta={`Borrar vértice ${verticeSel + 1}`}
                title={sel.perimetro.length <= 3 ? "Un predio necesita al menos 3 vértices" : "Borrar vértice (Supr)"}
                onClick={() => borrarVertice(verticeSel)}
                disabled={sel.perimetro.length <= 3}
              />
              </div>
            </div>
          )}

          {/* Recorrido GPS: botón grande para marcar cada vértice */}
          {herramienta === "recorrido" && (
            <div className="absolute inset-x-2 bottom-8 rounded-lg border border-pn-borde bg-white/95 p-3 shadow-lg sm:left-auto sm:w-[340px]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[13px] font-semibold text-pn-texto">Recorrido GPS · {recorrido.length} vértices</span>
                <button type="button" aria-label="Cancelar recorrido" onClick={() => cambiarHerramienta("navegar")} className="text-pn-sub">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className={`mb-2 text-[12.5px] ${gps.pos && gps.pos.precision > 10 ? "text-[#7A4B00]" : "text-pn-sub"}`}>
                {gps.error
                  ? gps.error
                  : gps.pos
                    ? `Precisión actual: ± ${Math.round(gps.pos.precision)} m${gps.pos.precision > 10 ? ". Es baja: espera unos segundos al aire libre." : ""}`
                    : "Buscando señal GPS…"}
              </p>
              <button type="button" onClick={marcarVertice} disabled={!gps.pos} className="mb-2 w-full rounded-lg bg-pn-navy py-4 text-[16px] font-semibold text-white disabled:opacity-50">
                Marcar vértice aquí
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setRecorrido((r) => r.slice(0, -1))} disabled={!recorrido.length} className="rounded-md border border-pn-borde py-2 text-[13px] disabled:opacity-50">
                  Quitar el último
                </button>
                <button type="button" onClick={cerrarRecorrido} disabled={recorrido.length < 3} className="rounded-md bg-[#287A59] py-2 text-[13px] font-medium text-white disabled:opacity-50">
                  Cerrar predio
                </button>
              </div>
            </div>
          )}
        </div>

        {sel ? (
          <RielPestanas pestanas={pestanasExt} activa={pestana} abierto={verLateral} elegir={abrirPestana} alternar={setVerLateral} />
        ) : (
          <RielPestanas pestanas={[{ id: "cartera", etiqueta: "Cartera", icono: Building2 }]} activa="cartera" abierto={verLateral} elegir={() => setVerLateral(true)} alternar={setVerLateral} />
        )}

        {(() => {
          const contenido = (
            <>
          {esAncho && <h2 className="mb-2 px-0.5 text-[13px] font-semibold text-pn-texto">{sel ? SECCIONES_EXTERIOR.find((s) => s.id === pestana)?.etiqueta : "Cartera"}</h2>}
          {sel ? (
            <PanelExterior
              inm={sel}
              seccion={pestana}
              proyectos={proyectos}
              cambiar={cambiar}
              borrar={() => void borrarInmueble()}
              clientes={clientes}
              herramienta={herramienta}
              setHerramienta={cambiarHerramienta}
              elementoSel={elementoSel}
              setElementoSel={setElementoSel}
              borrarElemento={borrarElemento}
              ladoSel={ladoSel}
              setLadoSel={setLadoSel}
              ubicarConGps={ubicarConGps}
              gpsBuscando={gps.buscando}
              gpsError={gps.error}
              volarA={(p, z) => mapa.current?.volarA(p, z)}
              verSituacion={verSituacion}
              setVerSituacion={setVerSituacion}
              crearPersonal={crearPersonal}
              editarPersonal={editarPersonal}
              personales={datos.catalogo ?? []}
              hallazgoSel={hallazgoSel}
              setHallazgoSel={setHallazgoSel}
            />
          ) : (
            <Cartera
              datos={datos}
              proyectos={proyectos}
              filtro={filtroProyecto}
              setFiltro={(f) => {
                setFiltroProyecto(f);
                setTimeout(() => mapa.current?.volarCartera(), 50);
              }}
              elegir={elegirInmueble}
              agregar={agregarInmueble}
              cargarEjemplos={cargarEjemplos}
            />
          )}
            </>
          );
          if (esAncho)
            return (
              <aside
                aria-hidden={!verLateral || undefined}
                ref={(el) => el && (verLateral ? el.removeAttribute("inert") : el.setAttribute("inert", ""))}
                className={`shrink-0 transition-[width,opacity,margin] duration-300 ease-out motion-reduce:transition-none ${enTrabajo ? "lg:h-full" : "lg:h-[calc(100dvh-230px)]"} ${
                  verLateral ? "w-[320px] overflow-y-auto opacity-100" : "-ml-3 w-0 overflow-hidden opacity-0"
                }`}
              >
                <div className="w-[320px]">{contenido}</div>
              </aside>
            );
          const colocando = estaColocando(herramienta);
          const seccion = sel ? SECCIONES_EXTERIOR.find((x) => x.id === pestana)?.etiqueta : "Cartera";
          return (
            <>
            {enTrabajo && !pendiente && altoCajonVisible < window.innerHeight * 0.7 && (
              <BarraTrabajo
                herramienta={herramienta}
                vertical={false}
                ubicacionActiva={seguirme}
                onAccion={alAccion}
                className="fixed left-1/2 z-[45] -translate-x-1/2"
                style={{ bottom: altoCajonVisible + 8 }}
              />
            )}
            <CajonInferior
              nivel={nivelCajon}
              setNivel={setNivelCajon}
              plegado={colocando || arrastrandoElemento || !!pendiente}
              onAlto={setAltoCajonVisible}
              resumen={
                herramienta === "hallazgo"
                  ? "Toca el mapa donde está el hallazgo"
                  : colocando
                  ? `Toca el mapa donde va: ${SIMBOLOS[herramienta.slice(8) as TipoSimbolo].etiqueta.toLowerCase()}`
                  : sel
                    ? `${seccion} · ${sel.nombre}`
                    : `Cartera · ${visibles.length} ${visibles.length === 1 ? "inmueble" : "inmuebles"}`
              }
              cabecera={sel ? <FilaPestanas pestanas={pestanasExt} activa={pestana} elegir={abrirPestana} /> : undefined}
            >
              {contenido}
            </CajonInferior>
            </>
          );
        })()}
      </div>

      {vista === "croquis" && sel && (
        <div className={enTrabajo ? "min-h-0 flex-1 overflow-auto rounded-md bg-white p-2" : "contents"}>
        <CroquisEditor
          key={sel.id}
          croquis={sel.croquis}
          onChange={cambiarCroquis}
          predio={predio}
          origenGeo={origenPredio(sel)}
          crearPersonal={crearPersonal}
          editarPersonal={editarPersonal}
          personales={datos.catalogo ?? []}
          onHallazgo={(simboloId) => {
            const id = nuevoId("h");
            cambiar((i) => ({ ...i, hallazgos: [...(i.hallazgos ?? []), { id, titulo: "", fecha: new Date().toISOString(), elementoId: simboloId, fotos: [], estado: "propuesta" }] }));
            setHallazgoSel(id);
          }}
        />
        </div>
      )}
    </div>
    </ExpedienteContexto.Provider>
  );
}

const TEXTO_SOLO_EQUIPO = "Por ahora se guarda en este navegador. Para guardar en la base de datos falta que el administrador active la propuesta 14.";

/** Inmuebles agrupados por proyecto, en el orden de la lista de proyectos; al final, los que no tienen. */
function porProyecto(inmuebles: Inmueble[], proyectos: ProyectoPlano[] | null) {
  const grupos = new Map<string, { id: string | null; nombre: string; inmuebles: Inmueble[] }>();
  for (const pr of proyectos ?? []) grupos.set(pr.id, { id: pr.id, nombre: nombreProyecto(pr), inmuebles: [] });
  for (const i of inmuebles) {
    const k = i.proyectoId ?? "";
    if (!grupos.has(k)) grupos.set(k, { id: i.proyectoId ?? null, nombre: i.proyectoId ? (i.proyectoNombre ?? "Proyecto") : "Sin proyecto", inmuebles: [] });
    grupos.get(k)!.inmuebles.push(i);
  }
  const sin = grupos.get("");
  grupos.delete("");
  return [...[...grupos.values()].filter((g) => g.inmuebles.length), ...(sin ? [sin] : [])];
}

/** Lista lateral de inmuebles, por proyecto: acceso directo a cada uno desde cualquier vista. */
function ListaInmuebles({ datos, proyectos, selId, elegir, agregar, compacta }: { datos: Datos; proyectos: ProyectoPlano[] | null; selId: string | null; elegir: (id: string) => void; agregar: (proyectoId: string | null) => void; compacta?: boolean }) {
  const grupos = porProyecto(datos.inmuebles, proyectos);
  const conProyectos = grupos.some((g) => g.id);
  return (
    <div className="flex flex-col gap-2">
      {grupos.map((g) => (
        <div key={g.id ?? "sin"} className="flex flex-col gap-0.5">
          {conProyectos && (
            <div className="flex items-center gap-1 px-1.5 pt-1">
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-pn-sub" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-pn-sub" title={g.nombre}>{g.nombre}</span>
              {g.id && (
                <button type="button" onClick={() => agregar(g.id)} title="Agregar otro inmueble a este proyecto" aria-label={`Agregar inmueble a ${g.nombre}`} className="rounded p-0.5 text-pn-navy hover:bg-pn-calido">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
          {g.inmuebles.map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => elegir(i.id)}
              aria-current={i.id === selId ? "true" : undefined}
              className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-left ${i.id === selId ? "bg-pn-navy text-white" : "hover:bg-pn-calido"}`}
            >
              <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: ESTADO_INFO[i.estado].color }} aria-hidden="true" />
              <span className="min-w-0">
                <span className={`block text-[13px] font-medium leading-snug ${compacta ? "" : "truncate"}`}>{i.nombre}</span>
                <span className={`block text-[11.5px] ${i.id === selId ? "text-white/75" : "text-pn-sub"}`}>
                  {i.municipio || "Sin municipio"} · {ESTADO_INFO[i.estado].etiqueta}
                </span>
              </span>
            </button>
          ))}
        </div>
      ))}
      <button type="button" onClick={() => agregar(null)} className="mt-1 flex items-center justify-center gap-1 rounded-md border border-dashed border-pn-acero px-2 py-2 text-[12.5px] text-pn-texto">
        <Plus className="h-3.5 w-3.5" /> Nuevo inmueble
      </button>
    </div>
  );
}

/** Cartera (F-14): todos los inmuebles o los de un proyecto, con su estado. */
function Cartera({
  datos, proyectos, filtro, setFiltro, elegir, agregar, cargarEjemplos,
}: {
  datos: Datos; proyectos: ProyectoPlano[] | null; filtro: string; setFiltro: (f: string) => void;
  elegir: (id: string) => void; agregar: (proyectoId?: string | null) => void; cargarEjemplos: () => void;
}) {
  const lista = filtro ? datos.inmuebles.filter((i) => i.proyectoId === filtro) : datos.inmuebles;
  const usados = new Set(datos.inmuebles.map((i) => i.proyectoId).filter(Boolean));
  return (
    <div className="flex flex-col gap-3">
      <section className="rounded-md border border-pn-borde bg-white p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-pn-texto">Cartera de inmuebles</h3>
          <button type="button" onClick={() => agregar()} className="flex shrink-0 items-center gap-1 rounded-md bg-pn-navy px-2.5 py-1.5 text-[12.5px] font-medium text-white">
            <Plus className="h-3.5 w-3.5" /> Nuevo inmueble
          </button>
        </div>
        <label className="mb-2 block">
          <span className="mb-1 block text-[12px] font-medium text-pn-sub">Proyecto</span>
          <select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="w-full rounded-md border border-pn-borde bg-white px-2.5 py-2 text-[13.5px] text-pn-texto">
            <option value="">Todos los proyectos</option>
            {(proyectos ?? []).map((p) => (
              <option key={p.id} value={p.id}>{nombreProyecto(p)}{usados.has(p.id) ? "" : " (sin inmuebles)"}</option>
            ))}
          </select>
        </label>
        {filtro && <p className="mb-2 text-[12px] text-pn-sub">“Nuevo inmueble” lo agrega a este proyecto. En el mapa se ven solo los suyos.</p>}
        {lista.length === 0 ? (
          <div className="rounded-md bg-pn-calido px-3 py-3 text-[12.5px] text-pn-sub">
            {filtro ? "Este proyecto todavía no tiene inmuebles." : "Todavía no hay inmuebles."} Usa “Nuevo inmueble” para empezar.
            {!filtro && (
              <button type="button" onClick={cargarEjemplos} className="mt-2 block font-medium text-pn-navy underline-offset-2 hover:underline">
                Cargar inmuebles de ejemplo para practicar
              </button>
            )}
          </div>
        ) : (
          <ul className="flex flex-col gap-1">
            {lista.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => elegir(i.id)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-pn-calido">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: ESTADO_INFO[i.estado].color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-pn-texto">{i.nombre}</span>
                    <span className="block truncate text-[12px] text-pn-sub">
                      {i.municipio || "Sin municipio"} · {ESTADO_INFO[i.estado].etiqueta}
                      {i.perimetro.length >= 3 && ` · ${fmtM2(area(i.perimetro.map((v) => [v.lng, v.lat])))}`}
                      {!filtro && i.proyectoNombre && ` · ${i.proyectoNombre}`}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-pn-sub" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-md border border-pn-borde bg-white p-3" aria-label="Simbología de estados">
        <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-pn-sub">Estado del proyecto</h3>
        <ul className="grid grid-cols-2 gap-1.5 text-[12.5px] text-pn-texto">
          {ESTADOS.map((s) => (
            <li key={s} className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ background: ESTADO_INFO[s].color }} /> {ESTADO_INFO[s].etiqueta}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
