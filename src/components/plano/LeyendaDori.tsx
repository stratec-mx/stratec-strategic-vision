// Leyenda de la cámara seleccionada: apertura y hasta dónde llega cada nivel de detalle (DORI).
import { NIVELES_DORI, opticaCamara } from "@/lib/plano/camaraOptica";
import type { DatosCamara, Ficha } from "@/lib/plano/simbolos";

const fmt = (n: number) => n.toLocaleString("es-MX", { maximumFractionDigits: 1 });

export function LeyendaDori({ ficha, camara }: { ficha?: Ficha; camara: DatosCamara }) {
  const o = opticaCamara(ficha);
  if (!o.distancias)
    return (
      <p className="rounded-md bg-pn-calido px-2.5 py-2 text-[12px] text-pn-sub">
        Elige un perfil, o captura resolución y lente (o la apertura del fabricante), y el cono se pinta con las zonas de identificación, reconocimiento, observación y detección.
      </p>
    );
  return (
    <div className="rounded-md border border-pn-borde p-2.5 text-[12.5px]">
      <p className="mb-1.5 font-medium text-pn-texto">
        Apertura {o.angulo}°{" "}
        <span className="font-normal text-pn-sub">
          ({o.origenAngulo === "fabricante" ? "dato del fabricante" : o.origenAngulo === "ojo_de_pez" ? "ojo de pez" : "calculada con lente y sensor"})
        </span>
      </p>
      <ul className="flex flex-col gap-1">
        {NIVELES_DORI.map((n) => {
          const d = o.distancias![n.nivel];
          const fuera = d > camara.alcance;
          return (
            <li key={n.nivel} className="flex items-center gap-2" title={n.ayuda}>
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: n.color }} aria-hidden />
              <span className="text-pn-texto">{n.etiqueta}</span>
              <span className="ml-auto tnum font-semibold text-pn-texto">hasta {fmt(d)} m</span>
              {fuera && <span className="text-[11px] text-pn-sub">(recortado)</span>}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[11.5px] text-pn-sub">
        {o.ir === 0 ? "Sin visión nocturna: de noche no ve." : o.ir ? `De noche, hasta ${fmt(o.ir)} m (infrarrojo).` : "Captura el alcance IR para ver la cobertura nocturna."} Cálculo de referencia (norma IEC 62676-4); el alcance real depende de la luz y la instalación.
      </p>
    </div>
  );
}
