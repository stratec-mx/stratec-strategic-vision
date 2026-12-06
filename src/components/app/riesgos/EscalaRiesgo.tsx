// La escala con que se valora: niveles de probabilidad e impacto y bandas de
// riesgo. Se muestra antes de la matriz para que quede definida primero.
import {
  BANDAS_PREDETERMINADAS, ETIQUETAS_IMPACTO, ETIQUETAS_PROBABILIDAD,
  type Biblioteca, type NivelEscala,
} from "@/lib/mdesr";
import { NivelBadge } from "@/components/app/mdesr/ui";

const nivelesPorEje = (niveles: NivelEscala[], eje: NivelEscala["axis"], respaldo: string[]) => {
  const propios = niveles.filter((n) => n.axis === eje).sort((a, b) => a.value - b.value);
  if (propios.length) return propios;
  return [1, 2, 3, 4, 5].map((v) => ({ axis: eje, value: v, label: respaldo[v], descriptor: null }));
};

export function EscalaRiesgo({ escala }: { escala: Biblioteca["escala"] }) {
  const niveles = escala?.niveles ?? [];
  const bandas = escala?.bandas?.length ? escala.bandas : BANDAS_PREDETERMINADAS;
  const ejes = [
    { titulo: "Probabilidad", filas: nivelesPorEje(niveles, "probabilidad", ETIQUETAS_PROBABILIDAD) },
    { titulo: "Impacto", filas: nivelesPorEje(niveles, "impacto", ETIQUETAS_IMPACTO) },
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {ejes.map((eje) => (
        <div key={eje.titulo}>
          <div className="mb-1 text-[12px] font-semibold text-pn-texto">{eje.titulo}</div>
          <ul className="space-y-1 text-[12px]">
            {eje.filas.map((n) => (
              <li key={n.value} className="flex gap-2">
                <span className="tnum w-4 shrink-0 font-semibold text-pn-texto">{n.value}</span>
                <span>
                  <span className="font-medium text-pn-texto">{n.label}</span>
                  {n.descriptor && <span className="text-pn-sub"> · {n.descriptor}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div>
        <div className="mb-1 text-[12px] font-semibold text-pn-texto">Nivel (probabilidad × impacto)</div>
        <ul className="space-y-1.5 text-[12px]">
          {bandas.map((b) => (
            <li key={b.level_code} className="flex items-start gap-2">
              <NivelBadge nivel={b.level_code} bandas={bandas} />
              <span className="text-pn-sub">
                <span className="tnum text-pn-texto">{b.min_score}–{b.max_score}</span>
                {b.required_response ? ` · ${b.required_response}` : ""}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-pn-sub">
          Si el escenario puede afectar la vida, requerir evacuación, comprometer la estructura o el cumplimiento legal,
          la base sube el nivel final según las reglas de escalamiento de la escala.
        </p>
      </div>
    </div>
  );
}
