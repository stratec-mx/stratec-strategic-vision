// Propuesta de cámara para lo dibujado: lee qué hay dentro del cono (accesos, plumas, torniquetes…),
// dice qué tiene que lograr la cámara (placas, rostro, observar; de día y de noche) y propone el modelo
// más justo que lo cumple. Las demás opciones quedan plegadas para no tapar el mapa.
import { CheckCircle2, AlertTriangle, Sparkles } from "lucide-react";
import { catalogoCamarasCargado, PERFILES_GENERICOS, perfilesDelCatalogo } from "@/lib/plano/camaraCatalogo";
import { ajustarZoom, faltantes, NIVELES_DORI, opticaCamara, requisitoCamara, sugerirModelos, type Necesidad, type NivelDori, type Sugerencia } from "@/lib/plano/camaraOptica";
import type { DatosCamara, Ficha } from "@/lib/plano/simbolos";
import { useCatalogoCamaras } from "./CatalogoCamaras";

const fmt = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 1 });

export function ModeloParaCono({
  ficha, camara, necesidad, onNivel, onElegir,
}: {
  ficha?: Ficha;
  camara: DatosCamara;
  necesidad: Necesidad;
  /** undefined = automático (lo que pide el mapa). */
  onNivel: (n: NivelDori | undefined) => void;
  onElegir: (perfil: string | undefined, lenteMm?: number) => void;
}) {
  useCatalogoCamaras();
  const req = requisitoCamara(ficha, camara, necesidad);
  const nivelFijado = NIVELES_DORI.some((n) => n.nivel === ficha?.nivel_requerido);
  const actual = opticaCamara(ficha);
  const tieneModelo = actual.distancias !== undefined;
  const falta = tieneModelo ? faltantes(actual, req) : [];
  // El modelo actual es de zoom y puede cumplir cerrando el lente.
  const zoom = falta.length > 0 ? ajustarZoom(ficha, req) : undefined;
  const zoomCumple = zoom && zoom !== ficha && faltantes(opticaCamara(zoom), req).length === 0 ? Number(zoom.lente_mm) : undefined;
  const catalogo = catalogoCamarasCargado();
  const buscar = !tieneModelo || (falta.length > 0 && zoomCumple === undefined);
  let sugeridos: Sugerencia[] = [];
  let genericos = !catalogo;
  if (buscar) {
    if (catalogo) sugeridos = sugerirModelos(req, perfilesDelCatalogo());
    if (sugeridos.length === 0) {
      sugeridos = sugerirModelos(req, [...PERFILES_GENERICOS]);
      genericos = true;
    }
    sugeridos = sugeridos.filter((s) => s.nombre !== ficha?.perfil);
  }
  // Si nada cumple: lo más cercano, modelos que cumplen todo menos la apertura (la más amplia primero).
  const cercanos =
    buscar && sugeridos.length === 0
      ? sugerirModelos({ ...req, angulo: 1 }, catalogo ? perfilesDelCatalogo() : [...PERFILES_GENERICOS], 200)
          .filter((s) => s.optica.angulo! < 360)
          .sort((a, b) => b.optica.angulo! - a.optica.angulo!)
          .slice(0, 3)
      : [];
  const etiquetaNivel = NIVELES_DORI.find((n) => n.nivel === req.nivel)!.etiqueta.toLowerCase();
  const detalle = (s: Sugerencia) =>
    [
      s.lenteMm !== undefined ? `zoom a ${fmt(s.lenteMm)} mm` : "",
      `${s.optica.angulo}°`,
      `${etiquetaNivel} hasta ${fmt(s.optica.distancias![req.nivel])} m`,
      req.ir ? `noche ${fmt(s.optica.ir ?? 0)} m` : "",
      s.optica.lpr ? "lee placas" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  const [mejor, ...otros] = sugeridos;
  const pide = [
    nivelFijado ? `${etiquetaNivel} a ${fmt(req.alcance)} m` : necesidad.motivo,
    `cubrir ${Math.round(camara.angulo)}°`,
    req.ir ? `ver de noche hasta ${fmt(req.ir)} m` : "",
  ].filter(Boolean);

  const Fila = ({ s }: { s: Sugerencia }) => (
    <li className="flex items-center gap-2 rounded bg-pn-calido px-2 py-1.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-pn-texto" title={s.nombre}>{s.nombre}</span>
        <span className="text-[11.5px] text-pn-sub">{detalle(s)}</span>
      </span>
      <button type="button" onClick={() => onElegir(s.nombre, s.lenteMm)} className="shrink-0 rounded-md border border-pn-navy px-2 py-1 text-[12px] font-medium text-pn-navy hover:bg-white">
        Usar
      </button>
    </li>
  );

  return (
    <div className="rounded-md border border-pn-borde p-2.5 text-[12.5px]">
      <p className="mb-1 flex items-center gap-1.5 font-semibold text-pn-texto">
        <Sparkles className="h-3.5 w-3.5 text-[#B7791F]" aria-hidden /> Propuesta para lo dibujado
      </p>
      <p className="mb-2 text-pn-texto">
        <span className="text-pn-sub">El mapa pide: </span>
        {pide.join(" · ")}.
      </p>

      {tieneModelo &&
        (falta.length === 0 ? (
          <p className="flex items-start gap-1.5 text-pn-texto">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" aria-hidden /> La cámara elegida cumple.
          </p>
        ) : (
          <p className="flex items-start gap-1.5 text-pn-alerta">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> La cámara elegida no cumple: {falta.join("; ")}.
          </p>
        ))}

      {zoomCumple !== undefined && (
        <div className="mt-1.5 flex items-center gap-2 rounded bg-pn-calido px-2 py-1.5">
          <span className="flex-1 text-pn-texto">Con el zoom a {fmt(zoomCumple)} mm sí cumple ({opticaCamara(zoom).angulo}°).</span>
          <button type="button" onClick={() => onElegir(undefined, zoomCumple)} className="shrink-0 rounded-md border border-pn-navy px-2 py-1 text-[12px] font-medium text-pn-navy hover:bg-white">
            Ajustar
          </button>
        </div>
      )}

      {mejor && (
        <>
          <p className="mb-1 mt-2 text-[12px] text-pn-sub">
            {genericos ? (catalogo ? `Ningún modelo de ${catalogo.catalogo} cumple; perfil de referencia:` : "Recomendada (perfil de referencia, sin marca):") : `Recomendada de ${catalogo!.catalogo}:`}
          </p>
          <ul className="flex flex-col gap-1">
            <Fila s={mejor} />
          </ul>
          {otros.length > 0 && (
            <details className="mt-1">
              <summary className="cursor-pointer text-[12px] text-pn-navy">Otras {otros.length} que también cumplen</summary>
              <ul className="mt-1 flex flex-col gap-1">
                {otros.map((s) => (
                  <Fila key={s.nombre} s={s} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {buscar && !mejor && (
        <p className="mt-1 text-[12px] text-pn-sub">
          Ninguna cámara cubre {Math.round(camara.angulo)}° con ese detalle{req.ir ? " y esa visión nocturna" : ""}. Divide la zona en dos cámaras o cierra el cono hacia el objetivo
          {catalogo ? "" : ", o carga el catálogo del proveedor"}.
        </p>
      )}
      {cercanos.length > 0 && (
        <details className="mt-1" open>
          <summary className="cursor-pointer text-[12px] text-pn-navy">Cumplen si cierras el cono ({cercanos.length})</summary>
          <ul className="mt-1 flex flex-col gap-1">
            {cercanos.map((s) => (
              <Fila key={s.nombre} s={s} />
            ))}
          </ul>
        </details>
      )}

      <label className="mt-2 flex items-center gap-2 text-[12px] text-pn-sub">
        Detalle
        <select
          value={nivelFijado ? String(ficha!.nivel_requerido) : ""}
          onChange={(e) => onNivel((e.target.value || undefined) as NivelDori | undefined)}
          className="min-w-0 flex-1 rounded-md border border-pn-borde bg-white px-2 py-1 text-[12.5px] text-pn-texto"
        >
          <option value="">Automático (según el mapa)</option>
          {NIVELES_DORI.map((n) => (
            <option key={n.nivel} value={n.nivel}>
              {n.etiqueta}: {n.ayuda}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
