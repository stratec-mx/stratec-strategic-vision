// Catálogo de cámaras de un proveedor: se carga desde un archivo JSON del equipo y queda en este navegador.
// Los modelos de marca no se guardan en el código (repositorio público).
import { useRef, useState, useSyncExternalStore } from "react";
import { BookOpen, X } from "lucide-react";
import {
  cargarCatalogoCamaras, catalogoCamarasCargado, quitarCatalogoCamaras, suscribirCatalogo, versionCatalogo,
} from "@/lib/plano/camaraCatalogo";

/** Vuelve a pintar cuando se carga o se quita un catálogo. */
export const useCatalogoCamaras = () => useSyncExternalStore(suscribirCatalogo, versionCatalogo, versionCatalogo);

export function CatalogoCamaras() {
  useCatalogoCamaras();
  const actual = catalogoCamarasCargado();
  const archivo = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  const leer = async (f: File | undefined) => {
    if (!f) return;
    try {
      const r = cargarCatalogoCamaras(JSON.parse(await f.text()));
      setAviso(r.ok === false ? { ok: false, texto: r.error } : { ok: true, texto: `Listo: ${r.modelos} modelos de ${r.catalogo}.` });
    } catch {
      setAviso({ ok: false, texto: "No se pudo leer el archivo. Debe ser el catálogo en formato .json." });
    }
    if (archivo.current) archivo.current.value = "";
  };

  return (
    <div className="rounded-md bg-pn-calido px-2.5 py-2 text-[12px] text-pn-sub">
      {actual ? (
        <div className="flex items-center gap-2">
          <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="text-pn-texto">
            Catálogo: <b>{actual.catalogo}</b> · {actual.modelos} modelos
          </span>
          <button type="button" onClick={() => archivo.current?.click()} className="ml-auto underline">
            Cambiar
          </button>
          <button type="button" onClick={() => { quitarCatalogoCamaras(); setAviso(null); }} aria-label="Quitar catálogo" title="Quitar catálogo" className="rounded p-0.5 hover:bg-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => archivo.current?.click()} className="flex items-center gap-1.5 font-medium text-pn-navy underline">
          <BookOpen className="h-3.5 w-3.5" aria-hidden /> Cargar catálogo de cámaras (.json)
        </button>
      )}
      <input ref={archivo} type="file" accept=".json,application/json" className="hidden" onChange={(e) => leer(e.target.files?.[0])} aria-label="Archivo del catálogo de cámaras" />
      {aviso && <p className={`mt-1 ${aviso.ok ? "text-pn-texto" : "text-pn-alerta"}`} role="status">{aviso.texto}</p>}
    </div>
  );
}
