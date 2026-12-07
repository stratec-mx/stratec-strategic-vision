// Percepción y cultura de seguridad: datos de la aplicación del cuestionario,
// distribución de respuestas por pregunta (agregada) y resumen por dimensión.
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Aviso, Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  AYUDAS, AVISO_PERCEPCION_RESULTADOS, AVISO_PRIVACIDAD_PERCEPCION, GRUPO_MINIMO, METODOS_PERCEPCION, OPCIONES_ESCALA_1_5, PREGUNTAS_INVERSAS,
  actualizarDiagnostico, distribucionDe, guardarRespuesta, perfilDe, preguntasPorInstrumento, resultadoPercepcion, resumenPercepcion,
  type Distribucion, type PerfilIntegral, type Pregunta, type Respuesta,
} from "@/lib/mdesr";
import { Campo, Encabezados, ListaSimple, Requiere15, celda, fila, useEjecutar, type PropsPestana } from "./comun";

type Meta = NonNullable<PerfilIntegral["percepcion"]>;
const CLAVES = OPCIONES_ESCALA_1_5.map((o) => o.id);

export function PestanaPercepcion({ exp, ctx, editable, recargar, actualizarExp }: PropsPestana) {
  const extras = exp.extras.columnas;
  const ed15 = editable && extras;
  const { ejecutar, ocupado } = useEjecutar();
  const perfil = useMemo(() => perfilDe(exp.diagnostico, exp.instrumentos), [exp.diagnostico, exp.instrumentos]);
  const [meta, setMeta] = useState<Meta>(perfil.percepcion ?? {});
  const grupo = preguntasPorInstrumento(exp).find((g) => g.instrumento.code === "DIS-PERC");
  const resumen = resumenPercepcion(exp);
  const tasa = meta.invitados && meta.respuestas != null && meta.invitados > 0
    ? Math.round((meta.respuestas / meta.invitados) * 1000) / 10 : null;

  const guardarMeta = () => ejecutar(async () => {
    await actualizarDiagnostico(ctx.sb, exp.diagnostico.id, { integral_profile: { ...perfil, percepcion: meta } }, exp.extras);
    await recargar();
  }, "Datos de la aplicación guardados");

  const alGuardar = (r: Respuesta) => actualizarExp((e) => ({
    ...e, respuestas: [...e.respuestas.filter((x) => x.question_id !== r.question_id || x.area_id), r],
  }));
  const num = (v: string) => (v === "" ? undefined : Math.max(0, Math.floor(Number(v)) || 0));

  if (!grupo) {
    return (
      <Tarjeta titulo="Percepción y cultura de seguridad">
        <Vacio texto="El diagnóstico no tiene el cuestionario de percepción. Agrega el módulo en la pestaña Ficha (Giro y módulos)." />
      </Tarjeta>
    );
  }

  return (
    <div>
      <Aviso>{AVISO_PRIVACIDAD_PERCEPCION}</Aviso>
      <Tarjeta titulo="Aplicación del cuestionario" descripcion="Se reportan n, tasa de respuesta, método y fechas." acciones={<Requiere15 activo={extras} />}>
        <fieldset disabled={!ed15} className="grid gap-3 md:grid-cols-4">
          <Campo id="pc-inv" etiqueta="Personas invitadas" ayuda={AYUDAS.percepcion.invitados}>
            <Input id="pc-inv" type="number" min={0} className="h-9" value={meta.invitados ?? ""} onChange={(e) => setMeta({ ...meta, invitados: num(e.target.value) })} />
          </Campo>
          <Campo id="pc-resp" etiqueta="Respuestas recibidas">
            <Input id="pc-resp" type="number" min={0} className="h-9" value={meta.respuestas ?? ""} onChange={(e) => setMeta({ ...meta, respuestas: num(e.target.value) })} />
          </Campo>
          <Campo etiqueta="Tasa de respuesta"><div className="flex h-9 items-center text-[13px] tnum">{tasa != null ? `${tasa} %` : "—"}</div></Campo>
          <Campo etiqueta="Método" ayuda={AYUDAS.percepcion.metodo}>
            <ListaSimple etiqueta="Método de aplicación" valor={meta.metodo ?? null} opciones={METODOS_PERCEPCION} vacio="Sin indicar" disabled={!ed15}
              onCambio={(v) => setMeta({ ...meta, metodo: (v ?? undefined) as Meta["metodo"] })} />
          </Campo>
          <Campo id="pc-desde" etiqueta="Desde">
            <Input id="pc-desde" type="date" className="h-9" value={meta.desde ?? ""} onChange={(e) => setMeta({ ...meta, desde: e.target.value || undefined })} />
          </Campo>
          <Campo id="pc-hasta" etiqueta="Hasta">
            <Input id="pc-hasta" type="date" className="h-9" value={meta.hasta ?? ""} onChange={(e) => setMeta({ ...meta, hasta: e.target.value || undefined })} />
          </Campo>
          <label className="col-span-2 flex items-center gap-2 self-end pb-2 text-[13px]">
            <Checkbox checked={!!meta.aviso_privacidad} aria-label="Se aplicó el aviso de privacidad"
              onCheckedChange={(v) => setMeta({ ...meta, aviso_privacidad: !!v })} />
            Se dio el aviso de privacidad a quienes respondieron
          </label>
          <Campo id="pc-notas" etiqueta="Notas de la aplicación" className="md:col-span-4">
            <Textarea id="pc-notas" rows={2} value={meta.notas ?? ""} onChange={(e) => setMeta({ ...meta, notas: e.target.value })} />
          </Campo>
        </fieldset>
        {ed15 && (
          <div className="mt-3 flex justify-end">
            <Button className="h-9 bg-pn-navy text-[13px]" disabled={ocupado} onClick={() => void guardarMeta()}>Guardar datos de la aplicación</Button>
          </div>
        )}
      </Tarjeta>

      <Tarjeta titulo="Resultados por pregunta"
        descripcion={`Captura cuántas personas eligieron cada opción. Con menos de ${GRUPO_MINIMO} respuestas válidas no se publica el promedio.`}>
        {grupo.secciones.map(({ seccion, preguntas }) => (
          <div key={seccion.id} className="mb-4 last:mb-0">
            <h4 className="mb-2 text-[13px] font-semibold text-pn-texto">{seccion.title}</h4>
            <ul className="divide-y divide-pn-borde">
              {preguntas.map((q) => (
                <PreguntaPercepcion key={q.id} pregunta={q} editable={editable} sb={ctx.sb} assessmentId={exp.diagnostico.id}
                  respuesta={exp.respuestas.find((r) => r.question_id === q.id && !r.area_id) ?? null} onGuardada={alGuardar} />
              ))}
            </ul>
          </div>
        ))}
      </Tarjeta>

      <Tarjeta titulo="Resumen por dimensión" descripcion={AVISO_PERCEPCION_RESULTADOS}>
        {resumen.length === 0 ? <Vacio texto="Todavía no hay resultados capturados." /> : (
          <table className="w-full text-[13px]">
            <Encabezados titulos={["Dimensión", "Promedio (1 a 5)", "n mínima"]} />
            <tbody>
              {resumen.map((r) => (
                <tr key={r.dimension} className={fila}>
                  <td className={celda}>{r.dimension}</td>
                  <td className={`${celda} tnum`}>{r.promedio != null ? r.promedio.toFixed(2) : "No se publica"}</td>
                  <td className={`${celda} tnum`}>{r.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-2 text-[11px] text-pn-sub">La pregunta inversa (PER-02) ya se presenta invertida: un valor alto siempre es favorable.</p>
      </Tarjeta>
    </div>
  );
}

function PreguntaPercepcion({
  pregunta: q, respuesta, editable, sb, assessmentId, onGuardada,
}: {
  pregunta: Pregunta; respuesta: Respuesta | null; editable: boolean; sb: PropsPestana["ctx"]["sb"]; assessmentId: string;
  onGuardada: (r: Respuesta) => void;
}) {
  const { ejecutar, ocupado } = useEjecutar();
  const escala = q.answer_type === "escala_1_5";
  const [dist, setDist] = useState<Distribucion>(() => distribucionDe(respuesta?.answer_options));
  const [texto, setTexto] = useState(respuesta?.answer_value ?? "");
  const inversa = PREGUNTAS_INVERSAS.includes(q.code);
  const res = resultadoPercepcion(dist, inversa);

  const guardar = () => ejecutar(async () => {
    const datos = escala
      ? { answer_value: null, answer_numeric: res.promedio, answer_options: { dist }, not_applicable: false, comment: null }
      : { answer_value: texto.trim() || null, answer_numeric: null, answer_options: null, not_applicable: false, comment: null };
    const id = await guardarRespuesta(sb, { id: respuesta?.id, assessment_id: assessmentId, question_id: q.id, area_id: null, ...datos });
    onGuardada({ id, assessment_id: assessmentId, question_id: q.id, area_id: null, origin: "consultor", review_status: "aceptada", ...datos });
  }, "Resultado guardado");

  return (
    <li className="py-3">
      <div className="text-[13px] text-pn-texto">
        <span className="mr-1.5 font-mono text-[11px] text-pn-sub">{q.code}</span>{q.text}
        {respuesta && <span className="ml-2 text-[11px] text-pn-sub">· capturada</span>}
      </div>
      {q.help_text && <p className="text-[11px] text-pn-sub">{q.help_text}</p>}
      {escala ? (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          {CLAVES.map((k) => (
            <label key={k} className="flex flex-col text-[11px] text-pn-sub">
              {/^\d$/.test(k) ? k : OPCIONES_ESCALA_1_5.label(k)}
              <Input type="number" min={0} className="h-8 w-16" aria-label={`${q.code} ${OPCIONES_ESCALA_1_5.label(k)}`} disabled={!editable}
                value={dist[k as keyof Distribucion] ?? ""}
                onChange={(e) => setDist({ ...dist, [k]: e.target.value === "" ? undefined : Math.max(0, Math.floor(Number(e.target.value)) || 0) })} />
            </label>
          ))}
          <div className="ml-2 text-[12px]">
            n = {res.n} · {res.publicable ? <>promedio <span className="font-semibold tnum">{res.promedio?.toFixed(2)}</span></> : `no se publica (menos de ${GRUPO_MINIMO})`}
          </div>
        </div>
      ) : (
        <Textarea className="mt-2" rows={2} aria-label={`Síntesis ${q.code}`} placeholder="Síntesis agrupada de las respuestas, sin nombres ni datos que identifiquen a alguien"
          disabled={!editable} value={texto} onChange={(e) => setTexto(e.target.value)} />
      )}
      {editable && (
        <Button type="button" className="mt-2 h-8 bg-pn-navy text-[12px]" disabled={ocupado} onClick={() => void guardar()}>Guardar</Button>
      )}
    </li>
  );
}
