// Mapa de calor 5×5 (probabilidad × impacto) con los colores de las bandas de
// la escala. Cada celda muestra cuántos escenarios caen ahí.
import {
  BANDAS_PREDETERMINADAS, ETIQUETAS_IMPACTO, ETIQUETAS_PROBABILIDAD, colorNivel, mapaCalor, nivelDe,
  type Banda, type EvaluacionRiesgo,
} from "@/lib/mdesr";

export function MapaCalor(p: {
  evaluaciones: Pick<EvaluacionRiesgo, "probability" | "impact">[];
  bandas?: Banda[];
  titulo?: string;
}) {
  const bandas = p.bandas?.length ? p.bandas : BANDAS_PREDETERMINADAS;
  const conteo = mapaCalor(p.evaluaciones);
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1 text-[12px]" aria-label={p.titulo ?? "Mapa de calor"}>
        <tbody>
          {conteo.map((fila, r) => {
            const impacto = 5 - r;
            return (
              <tr key={impacto}>
                <th scope="row" className="pr-2 text-right font-normal text-pn-sub">
                  {impacto} · {ETIQUETAS_IMPACTO[impacto]}
                </th>
                {fila.map((n, c) => {
                  const prob = c + 1;
                  const score = prob * impacto;
                  const nivel = nivelDe(score, bandas);
                  const color = colorNivel(nivel, bandas);
                  return (
                    <td key={prob} data-testid={`celda-${prob}-${impacto}`}
                      title={`Probabilidad ${prob} × impacto ${impacto} = ${score}`}
                      className="h-12 w-16 rounded text-center align-middle font-semibold"
                      style={{ backgroundColor: `${color}${n ? "E6" : "33"}`, color: n ? "#fff" : "#475467" }}>
                      {n || ""}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          <tr>
            <td />
            {[1, 2, 3, 4, 5].map((prob) => (
              <th key={prob} scope="col" className="px-1 pt-1 text-center font-normal text-pn-sub">
                {prob}<div className="text-[11px]">{ETIQUETAS_PROBABILIDAD[prob]}</div>
              </th>
            ))}
          </tr>
        </tbody>
      </table>
      <div className="mt-1 flex justify-between text-[11px] text-pn-sub">
        <span>Filas: impacto</span><span>Columnas: probabilidad</span>
      </div>
    </div>
  );
}
