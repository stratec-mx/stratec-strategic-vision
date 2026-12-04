// Del cono al modelo: con la apertura y la distancia dibujadas y el nivel de detalle que pide el trabajo,
// dice si la cámara elegida lo cumple y sugiere modelos del catálogo que sí.
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { catalogoCamarasCargado, PERFILES_GENERICOS, perfilesDelCatalogo } from "@/lib/plano/camaraCatalogo";
import { ajustarZoom, faltantes, NIVELES_DORI, nivelRequerido, opticaCamara, sugerirModelos, type NivelDori, type Sugerencia } from "@/lib/plano/camaraOptica";
import type { DatosCamara, Ficha } from "@/lib/plano/simbolos";
import { useCatalogoCamaras } from "./CatalogoCamaras";

const fmt = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 1 });

export function ModeloParaCono({
  ficha, camara, onNivel, onElegir,
}: { ficha?: Ficha; camara: DatosCamara; onNivel: (n: NivelDori) => void; onElegir: (perfil: string | undefined, lenteMm?: number) => void }) {
  useCatalogoCamaras();
  const nivel = nivelRequerido(ficha);
  const req = { angulo: camara.angulo, alcance: camara.alcance, nivel };
  const actual = opticaCamara(ficha);
  const tieneModelo = actual.distancias !== undefined;
  const falta = tieneModelo ? faltantes(actual, req) : [];
  // El modelo actual es de zoom y puede cumplir cerrando el lente.
  const zoom = falta.length > 0 ? ajustarZoom(ficha, req) : undefined;
  const zoomCumple = zoom && zoom !== ficha && faltantes(opticaCamara(zoom), req).length === 0 ? Number(zoom.lente_mm) : undefined;
  const catalogo = catalogoCamarasCargado();
  // Con catálogo cargado se sugieren sus modelos; si ninguno cumple, los perfiles genéricos de referencia.
  let sugeridos: ReturnType<typeof sugerirModelos> = [];
  let genericos = !catalogo;
  if (!tieneModelo || (falta.length > 0 && zoomCumple === undefined)) {
    if (catalogo) sugeridos = sugerirModelos(req, perfilesDelCatalogo());
    if (sugeridos.length === 0) {
      sugeridos = sugerirModelos(req, [...PERFILES_GENERICOS]);
      genericos = true;
    }
    sugeridos = sugeridos.filter((s) => s.nombre !== ficha?.perfil);
  }
  // Si nada cumple: lo más cercano, modelos que sí llegan a la distancia pero con menos apertura (la más amplia primero).
  const cercanos =
    (!tieneModelo || (falta.length > 0 && zoomCumple === undefined)) && sugeridos.length === 0
      ? sugerirModelos({ ...req, angulo: 1 }, catalogo ? perfilesDelCatalogo() : [...PERFILES_GENERICOS], 200)
          .filter((s) => s.optica.angulo! < 360)
          .sort((a, b) => b.optica.angulo! - a.optica.angulo!)
          .slice(0, 3)
      : [];
  const etiquetaNivel = NIVELES_DORI.find((n) => n.nivel === nivel)!.etiqueta.toLowerCase();
  const detalle = (s: Sugerencia) =>
    `${s.lenteMm !== undefined ? `zoom a ${fmt(s.lenteMm)} mm · ` : ""}${s.optica.angulo}° · ${etiquetaNivel} hasta ${fmt(s.optica.distancias![nivel])} m`;

  return (
    <div className="rounded-md border border-pn-borde p-2.5 text-[12.5px]">
      <p className="mb-1.5 font-medium text-pn-texto">¿Qué cámara necesito para lo dibujado?</p>
      <label className="mb-2 block">
        <span className="mb-1 block text-[12px] text-pn-sub">Al final del cono ({fmt(camara.alcance)} m, {Math.round(camara.angulo)}°) necesito:</span>
        <select value={nivel} onChange={(e) => onNivel(e.target.value as NivelDori)} className="w-full rounded-md border border-pn-borde bg-white px-2 py-1.5 text-[13px] text-pn-texto">
          {NIVELES_DORI.map((n) => (
            <option key={n.nivel} value={n.nivel}>
              {n.etiqueta}: {n.ayuda}
            </option>
          ))}
        </select>
      </label>

      {tieneModelo &&
        (falta.length === 0 ? (
          <p className="flex items-start gap-1.5 text-pn-texto">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" aria-hidden /> El modelo elegido cumple: {etiquetaNivel} en todo el cono.
          </p>
        ) : (
          <p className="flex items-start gap-1.5 text-pn-alerta">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> El modelo elegido no alcanza: {falta.join("; ")}.
          </p>
        ))}

      {sugeridos.length > 0 && (
        <>
          <p className="mb-1 mt-2 text-[12px] text-pn-sub">{genericos
              ? catalogo
                ? `Ningún modelo de ${catalogo.catalogo} cumple; perfiles genéricos de referencia que sí:`
                : "Perfiles genéricos que sí cumplen (carga el catálogo del proveedor para ver modelos):"
              : `Modelos de ${catalogo!.catalogo} que sí cumplen (de menor a mayor resolución):`}</p>
          <ul className="flex flex-col gap-1">
            {sugeridos.map((s) => (
              <li key={s.nombre} className="flex items-center gap-2 rounded bg-pn-calido px-2 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-pn-texto" title={s.nombre}>{s.nombre}</span>
                  <span className="text-[11.5px] text-pn-sub">
                    {detalle(s)}
                  </span>
                </span>
                <button type="button" onClick={() => onElegir(s.nombre, s.lenteMm)} className="shrink-0 rounded-md border border-pn-navy px-2 py-1 text-[12px] font-medium text-pn-navy hover:bg-white">
                  Usar
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {zoomCumple !== undefined && (
        <div className="mt-1.5 flex items-center gap-2 rounded bg-pn-calido px-2 py-1.5">
          <span className="flex-1 text-pn-texto">Con el zoom a {fmt(zoomCumple)} mm sí cumple ({opticaCamara(zoom).angulo}°).</span>
          <button type="button" onClick={() => onElegir(undefined, zoomCumple)} className="shrink-0 rounded-md border border-pn-navy px-2 py-1 text-[12px] font-medium text-pn-navy hover:bg-white">
            Ajustar
          </button>
        </div>
      )}
      {(!tieneModelo || (falta.length > 0 && zoomCumple === undefined)) && sugeridos.length === 0 && (
        <p className="mt-1 text-[12px] text-pn-sub">
          Ningún modelo cubre esa apertura a esa distancia. Prueba a dividir la zona en dos cámaras, acortar el alcance o pedir un nivel menor
          {catalogo ? "" : ", o carga el catálogo del proveedor"}.
        </p>
      )}
      {cercanos.length > 0 && (
        <>
          <p className="mb-1 mt-2 text-[12px] text-pn-sub">Llegan a {fmt(camara.alcance)} m si cierras la apertura:</p>
          <ul className="flex flex-col gap-1">
            {cercanos.map((s) => (
              <li key={s.nombre} className="flex items-center gap-2 rounded bg-pn-calido px-2 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-pn-texto" title={s.nombre}>{s.nombre}</span>
                  <span className="text-[11.5px] text-pn-sub">
                    {detalle(s)}
                  </span>
                </span>
                <button type="button" onClick={() => onElegir(s.nombre, s.lenteMm)} className="shrink-0 rounded-md border border-pn-navy px-2 py-1 text-[12px] font-medium text-pn-navy hover:bg-white">
                  Usar
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-1.5 text-[11px] text-pn-sub">En varifocales y PTZ se calcula el zoom necesario si la ficha trae la focal máxima.</p>
    </div>
  );
}
