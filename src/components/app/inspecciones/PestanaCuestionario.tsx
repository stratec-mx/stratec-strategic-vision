// Cuestionario: preguntas de los instrumentos del diagnóstico (menos
// percepción, que va en su pestaña), con guardado automático.
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  OPCIONES_ESCALA_1_5, RESPUESTAS_SI_NO, guardarRespuesta, moduloDePregunta, preguntasPorInstrumento,
  type Pregunta, type Respuesta,
} from "@/lib/mdesr";
import { BotonLiga, ListaSimple, mensajeError, type PropsPestana } from "./comun";
import { FormularioHallazgo, type Semilla } from "./PestanaHallazgos";

const ESPERA_MS = 800;

/** Opciones de una pregunta de opción: arreglo de textos o de { valor, etiqueta }. */
export const opcionesDe = (options: unknown): { id: string; label: string }[] =>
  Array.isArray(options)
    ? options.map((o) => (typeof o === "string"
      ? { id: o, label: o }
      : { id: String((o as { valor?: unknown }).valor ?? ""), label: String((o as { etiqueta?: unknown }).etiqueta ?? (o as { valor?: unknown }).valor ?? "") }))
      .filter((o) => o.id)
    : [];

type Borrador = Pick<Respuesta, "answer_value" | "answer_numeric" | "answer_options" | "not_applicable" | "comment">;
const VACIO: Borrador = { answer_value: null, answer_numeric: null, answer_options: null, not_applicable: false, comment: null };

export function PestanaCuestionario(props: PropsPestana & { onIrHallazgos?: () => void }) {
  const { exp, editable, actualizarExp } = props;
  const [semilla, setSemilla] = useState<Semilla | null>(null);
  const grupos = useMemo(() => preguntasPorInstrumento(exp).filter((g) => g.instrumento.code !== "DIS-PERC"), [exp]);
  const respuestaDe = (q: Pregunta) => exp.respuestas.find((r) => r.question_id === q.id && !r.area_id) ?? null;
  const conHallazgo = new Set(exp.hallazgos.map((h) => h.question_id).filter(Boolean));

  if (!grupos.length) {
    return <Tarjeta titulo="Cuestionario"><Vacio texto="Este diagnóstico no tiene instrumentos. Revisa el giro y los módulos en la pestaña Ficha." /></Tarjeta>;
  }

  const alGuardar = (r: Respuesta) => actualizarExp((e) => ({
    ...e,
    respuestas: [...e.respuestas.filter((x) => x.id !== r.id && !(x.question_id === r.question_id && !x.area_id)), r],
  }));

  return (
    <div>
      <p className="mb-3 text-[12px] text-pn-sub">
        Las respuestas se guardan solas. «No se pudo verificar» deja la pregunta contestada como pendiente de validar.
        Las preguntas críticas contestadas «No» necesitan un hallazgo antes de enviar a revisión.
      </p>
      {grupos.map(({ instrumento, secciones }) => {
        const preguntas = secciones.flatMap((s) => s.preguntas);
        const contestadas = preguntas.filter((q) => respuestaDe(q)).length;
        return (
          <Tarjeta key={instrumento.versionId} titulo={instrumento.name}
            descripcion={`${instrumento.code} · versión ${instrumento.versionLabel}`}
            acciones={<span className="tnum text-[12px] text-pn-sub">{contestadas} de {preguntas.length} contestadas</span>}>
            {secciones.map(({ seccion, preguntas: qs }) => (
              <div key={seccion.id} className="mb-4 last:mb-0">
                <h4 className="mb-2 text-[13px] font-semibold text-pn-texto">{seccion.title}</h4>
                <ol className="divide-y divide-pn-borde">
                  {qs.map((q) => (
                    <PreguntaFila key={q.id} pregunta={q} respuesta={respuestaDe(q)} assessmentId={exp.diagnostico.id} editable={editable}
                      sb={props.ctx.sb} onGuardada={alGuardar}
                      sinHallazgo={q.is_critical && !conHallazgo.has(q.id)}
                      onCrearHallazgo={() => setSemilla({ question_id: q.id, source_module: moduloDePregunta(exp, q.id), title: q.text })} />
                  ))}
                </ol>
              </div>
            ))}
          </Tarjeta>
        );
      })}
      {semilla && <FormularioHallazgo {...props} semilla={semilla} onCerrar={() => setSemilla(null)} />}
    </div>
  );
}

function PreguntaFila({
  pregunta: q, respuesta, assessmentId, editable, sb, onGuardada, sinHallazgo, onCrearHallazgo,
}: {
  pregunta: Pregunta; respuesta: Respuesta | null; assessmentId: string; editable: boolean;
  sb: PropsPestana["ctx"]["sb"]; onGuardada: (r: Respuesta) => void; sinHallazgo: boolean; onCrearHallazgo: () => void;
}) {
  const [b, setB] = useState<Borrador>(() => (respuesta ? {
    answer_value: respuesta.answer_value, answer_numeric: respuesta.answer_numeric, answer_options: respuesta.answer_options,
    not_applicable: respuesta.not_applicable, comment: respuesta.comment,
  } : VACIO));
  const [estado, setEstado] = useState<"" | "pendiente" | "guardando" | "guardado" | "error">("");
  const [error, setError] = useState("");
  const [verComentario, setVerComentario] = useState(!!respuesta?.comment);
  const id = useRef<string | undefined>(respuesta?.id);
  const pendiente = useRef<Borrador | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const guardarYa = async (datos: Borrador) => {
    pendiente.current = null;
    setEstado("guardando");
    try {
      const nuevo = await guardarRespuesta(sb, { id: id.current, assessment_id: assessmentId, question_id: q.id, area_id: null, ...datos });
      id.current = nuevo;
      setEstado("guardado");
      setError("");
      onGuardada({ id: nuevo, assessment_id: assessmentId, question_id: q.id, area_id: null, origin: "consultor", review_status: "aceptada", ...datos });
    } catch (e) {
      setEstado("error");
      setError(mensajeError(e, "No se pudo guardar la respuesta"));
    }
  };

  // Al salir de la pestaña, guarda lo que quedó pendiente.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (pendiente.current) void guardarYa(pendiente.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cambiar = (parcial: Partial<Borrador>) => {
    const nuevo = { ...b, ...parcial };
    setB(nuevo);
    pendiente.current = nuevo;
    setEstado("pendiente");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void guardarYa(nuevo); }, ESPERA_MS);
  };

  const contestadaNo = !b.not_applicable && b.answer_value === "no";
  const boton = (valor: string, etiqueta: string, extra: Partial<Borrador> = {}) => {
    const activo = b.answer_value === valor && !b.not_applicable;
    return (
      <button key={valor} type="button" aria-pressed={activo} disabled={!editable}
        onClick={() => cambiar({ answer_value: valor, not_applicable: false, ...extra })}
        className={`rounded-md border px-2.5 py-1 text-[12px] font-medium disabled:opacity-60 ${activo
          ? "border-pn-navy bg-pn-navy text-white"
          : "border-pn-borde bg-white text-pn-texto hover:bg-pn-calido"}`}>
        {etiqueta}
      </button>
    );
  };

  let control: React.ReactNode;
  switch (q.answer_type) {
    case "si_no_ns":
      control = <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Respuesta ${q.code}`}>{RESPUESTAS_SI_NO.map((o) => boton(o.id, o.label))}</div>;
      break;
    case "escala_1_5":
      control = (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Respuesta ${q.code}`}>
          {OPCIONES_ESCALA_1_5.filter((o) => o.id !== "na").map((o) =>
            boton(o.id, /^\d$/.test(o.id) ? o.id : o.label, { answer_numeric: /^\d$/.test(o.id) ? Number(o.id) : null }))}
        </div>
      );
      break;
    case "numero":
      control = (
        <Input type="number" className="h-9 w-40" aria-label={`Respuesta ${q.code}`} disabled={!editable || b.not_applicable}
          value={b.answer_numeric ?? ""} onChange={(e) => cambiar({ answer_numeric: e.target.value === "" ? null : Number(e.target.value), answer_value: null })} />
      );
      break;
    case "fecha":
      control = (
        <Input type="date" className="h-9 w-44" aria-label={`Respuesta ${q.code}`} disabled={!editable || b.not_applicable}
          value={b.answer_value ?? ""} onChange={(e) => cambiar({ answer_value: e.target.value || null })} />
      );
      break;
    case "opcion_unica":
      control = (
        <ListaSimple etiqueta={`Respuesta ${q.code}`} valor={b.answer_value} opciones={opcionesDe(q.options)} vacio="Sin contestar"
          disabled={!editable || b.not_applicable} className="h-9 w-72" onCambio={(v) => cambiar({ answer_value: v })} />
      );
      break;
    case "opcion_multiple": {
      const elegidas = Array.isArray(b.answer_options) ? (b.answer_options as string[]) : [];
      control = (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {opcionesDe(q.options).map((o) => (
            <label key={o.id} className="flex items-center gap-2 text-[12px]">
              <Checkbox checked={elegidas.includes(o.id)} disabled={!editable || b.not_applicable} aria-label={o.label}
                onCheckedChange={(v) => cambiar({ answer_options: v ? [...elegidas, o.id] : elegidas.filter((x) => x !== o.id) })} />
              {o.label}
            </label>
          ))}
        </div>
      );
      break;
    }
    default:
      control = (
        <Textarea rows={2} aria-label={`Respuesta ${q.code}`} disabled={!editable || b.not_applicable} value={b.answer_value ?? ""}
          onChange={(e) => cambiar({ answer_value: e.target.value || null })} />
      );
  }

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-pn-texto">
            <span className="mr-1.5 font-mono text-[11px] text-pn-sub">{q.code}</span>
            {q.text}
            {q.is_critical && (
              <span className="ml-2 inline-flex items-center rounded-full border border-red-300 px-2 py-0.5 text-[10px] font-semibold text-red-800">Crítica</span>
            )}
          </div>
          {q.help_text && <p className="mt-0.5 text-[11px] text-pn-sub">{q.help_text}</p>}
        </div>
        <span className="text-[11px] text-pn-sub" aria-live="polite">
          {estado === "guardando" && <Loader2 className="inline h-3 w-3 animate-spin" aria-label="Guardando" />}
          {estado === "guardado" && <><Check className="inline h-3 w-3 text-green-700" /> Guardado</>}
          {estado === "pendiente" && "Sin guardar"}
          {!estado && (respuesta ? "Contestada" : "Sin contestar")}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        {control}
        <label className="flex items-center gap-2 text-[12px] text-pn-sub">
          <Checkbox checked={b.not_applicable} disabled={!editable} aria-label={`No aplica ${q.code}`}
            onCheckedChange={(v) => cambiar({ not_applicable: !!v })} />
          No aplica
        </label>
        {!verComentario && editable && <BotonLiga onClick={() => setVerComentario(true)}>Agregar comentario</BotonLiga>}
      </div>
      {verComentario && (
        <Input className="mt-2 h-8 text-[12px]" aria-label={`Comentario ${q.code}`} placeholder="Comentario (lo observado, sin nombres)"
          disabled={!editable} value={b.comment ?? ""} onChange={(e) => cambiar({ comment: e.target.value || null })} />
      )}
      {estado === "error" && <p role="alert" className="mt-1 text-[12px] text-red-700">{error}</p>}
      {q.is_critical && contestadaNo && sinHallazgo && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-[12px] text-red-900">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          Pregunta crítica contestada «No»: registra el hallazgo.
          {editable && <BotonLiga onClick={onCrearHallazgo}>Crear hallazgo</BotonLiga>}
        </div>
      )}
    </li>
  );
}
