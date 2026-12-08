// Fotos de un elemento, colindancia o hallazgo: tomar con la cámara o subir de la galería (D-P9).

import { useEffect, useRef, useState } from "react";
import { Camera, CloudUpload, ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { nuevoId } from "@/lib/plano/croquis";
import { avisoExpediente, useExpediente } from "@/lib/plano/expediente";
import { borrarFoto, guardarFoto, leerFoto, reducir, ubicacionRapida, type FotoRef } from "@/lib/plano/fotos";

function Miniatura({ foto, abrir }: { foto: FotoRef; abrir: (url: string) => void }) {
  const [url, setUrl] = useState<string | null>(foto.url ?? null);
  useEffect(() => {
    if (foto.url) return;
    let creada: string | null = null;
    let vivo = true;
    leerFoto(foto.id)
      .then((b) => {
        if (b && vivo) {
          creada = URL.createObjectURL(b);
          setUrl(creada);
        }
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      if (creada) URL.revokeObjectURL(creada);
    };
  }, [foto.id, foto.url]);
  return (
    <button type="button" onClick={() => url && abrir(url)} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md border border-pn-borde bg-pn-calido" aria-label="Ver foto">
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span className="text-[10px] text-pn-sub">sin archivo</span>}
      {foto.personas && <span className="absolute bottom-0 left-0 right-0 bg-pn-alerta/90 text-[9px] leading-4 text-white">no sale en PDF</span>}
      {foto.origen === "galeria" && !foto.url && <span className="absolute right-0 top-0 rounded-bl bg-pn-navy/85 px-1 text-[9px] leading-4 text-white">galería</span>}
    </button>
  );
}

/**
 * Evidencia fotográfica. "Anexar evidencia" abre la cámara trasera del teléfono (varias fotos seguidas);
 * cada foto se guarda en el equipo y, si el inmueble está ligado a un diagnóstico, se anexa al expediente.
 */
export function FotosElemento({ fotos, cambiar, descripcion = "Plano" }: { fotos: FotoRef[]; cambiar: (f: FotoRef[]) => void; descripcion?: string }) {
  const expediente = useExpediente();
  const aviso = avisoExpediente(expediente);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [personas, setPersonas] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [grande, setGrande] = useState<string | null>(null);

  const agregar = async (archivos: FileList | null, origen: FotoRef["origen"]) => {
    if (!archivos?.length) return;
    // Se copian ya: el campo se limpia enseguida y la lista del navegador quedaría vacía tras la espera.
    const lista = Array.from(archivos);
    setSubiendo(true);
    setError(null);
    try {
      const donde = await ubicacionRapida();
      const nuevas: FotoRef[] = [];
      for (const a of lista) {
        const id = nuevoId("f");
        const blob = await reducir(a);
        await guardarFoto(id, blob);
        nuevas.push({ id, fecha: new Date(a.lastModified || Date.now()).toISOString(), origen, personas, ...(donde ?? {}) });
      }
      cambiar([...fotos, ...nuevas]);
      // Al expediente del diagnóstico (si lo hay). Si falla (sin señal, sin permiso), la foto sigue en el equipo.
      if (expediente?.estado === "listo") {
        const subidas: Record<string, string> = {};
        for (const n of nuevas) {
          try {
            const blob = await leerFoto(n.id);
            if (!blob) continue;
            const archivo = new File([blob], `${n.id}.jpg`, { type: "image/jpeg", lastModified: Date.parse(n.fecha) || Date.now() });
            subidas[n.id] = await expediente.subir(archivo, n.personas, descripcion);
          } catch (e) {
            setError(`La foto quedó en este equipo, pero no se pudo anexar al expediente${e instanceof Error && e.message ? `: ${e.message}` : "."}`);
          }
        }
        if (Object.keys(subidas).length)
          cambiar([...fotos, ...nuevas.map((n) => (subidas[n.id] ? { ...n, evidenciaId: subidas[n.id] } : n))]);
      }
    } catch {
      setError("No se pudo guardar la foto en este equipo.");
    } finally {
      setSubiendo(false);
    }
  };

  const quitar = (f: FotoRef) => {
    if (!window.confirm("¿Borrar esta foto?")) return;
    if (!f.url) void borrarFoto(f.id).catch(() => undefined);
    cambiar(fotos.filter((x) => x.id !== f.id));
  };

  return (
    <div>
      <span className="mb-1 block text-[12px] font-medium text-pn-sub">
        Evidencia ({fotos.length}){fotos.some((f) => f.evidenciaId) ? ` · ${fotos.filter((f) => f.evidenciaId).length} en el expediente` : ""}
      </span>
      {fotos.length > 0 && (
        <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1">
          {fotos.map((f) => (
            <div key={f.id} className="relative">
              <Miniatura foto={f} abrir={setGrande} />
              <button type="button" onClick={() => quitar(f)} aria-label="Borrar foto" className="absolute -right-1 -top-1 rounded-full bg-white p-0.5 text-pn-alerta shadow">
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
      <label className="mb-1.5 flex items-center gap-2 text-[12px] text-pn-texto">
        <input type="checkbox" checked={personas} onChange={(e) => setPersonas(e.target.checked)} className="h-4 w-4" />
        Aparecen personas o placas (no sale en documentos)
      </label>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => camara.current?.click()} disabled={subiendo} className="flex min-h-[44px] flex-[3] items-center justify-center gap-1.5 rounded-md bg-pn-navy px-2 py-2 text-[13px] font-semibold text-white disabled:opacity-60">
          {subiendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Anexar evidencia
        </button>
        <button type="button" onClick={() => galeria.current?.click()} disabled={subiendo} aria-label="Anexar desde la galería" title="Desde la galería" className="flex min-h-[44px] flex-[2] items-center justify-center gap-1.5 rounded-md border border-pn-borde bg-white px-2 py-2 text-[12.5px] font-medium">
          <ImagePlus className="h-4 w-4" /> Galería
        </button>
      </div>
      {aviso && (
        <p className={`mt-1.5 flex items-start gap-1.5 text-[11.5px] ${aviso.alerta ? "text-[#7A4B00]" : "text-pn-sub"}`}>
          <CloudUpload className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> {aviso.texto}
        </p>
      )}
      {error && <p className="mt-1 text-[12px] text-pn-alerta">{error}</p>}
      <input ref={camara} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={(e) => { void agregar(e.target.files, "camara"); e.target.value = ""; }} />
      <input ref={galeria} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void agregar(e.target.files, "galeria"); e.target.value = ""; }} />
      {grande && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-label="Foto" onClick={() => setGrande(null)}>
          <img src={grande} alt="" className="max-h-full max-w-full rounded" />
          <button type="button" aria-label="Cerrar" className="absolute right-4 top-4 rounded-full bg-white p-2"><X className="h-5 w-5" /></button>
        </div>
      )}
    </div>
  );
}
