// Flujo de revisión: estado, pendientes antes de enviar, acciones permitidas,
// historial de aprobaciones y comentarios de revisión.
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Aviso, EstadoDiagnosticoBadge, Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  ACCIONES_FLUJO, DECISIONES_REVISION, ESTADOS_DIAGNOSTICO, MINIMO_COMENTARIO, accionesFlujo, atenderComentario, comentar, esAdmin,
  fechaCorta, hayRevisor, pendientesEnvio, puedeComentar, transicion,
  type AccionFlujo,
} from "@/lib/mdesr";
import { BotonLiga, Campo, Encabezados, ListaSimple, celda, fila, useEjecutar, type PropsPestana } from "./comun";

const ESTADO_COMENTARIO: Record<string, string> = { abierta: "Abierto", atendida: "Atendido", descartada: "Descartado" };

export function PestanaFlujo({ exp, ctx, recargar }: PropsPestana) {
  const { sb, sesion, nombres } = ctx;
  const d = exp.diagnostico;
  const { ejecutar, ocupado } = useEjecutar();
  const [revisor, setRevisor] = useState(false);
  const [accion, setAccion] = useState<AccionFlujo | null>(null);
  const [comentario, setComentario] = useState("");
  const [decision, setDecision] = useState<"favorable" | "con_observaciones" | null>(null);
  const [nuevo, setNuevo] = useState("");

  useEffect(() => {
    let vigente = true;
    hayRevisor(sb, d.project_id).then((v) => { if (vigente) setRevisor(v); }).catch(() => undefined);
    return () => { vigente = false; };
  }, [sb, d.project_id]);

  const funciones = ctx.funciones[d.project_id] ?? [];
  const acciones = accionesFlujo(sesion, funciones, d, revisor);
  const pendientes = d.status === "borrador" ? pendientesEnvio(exp) : [];
  const def = accion ? ACCIONES_FLUJO.find((a) => a.id === accion) : null;
  const comentarioCorto = !!def?.pideComentario && comentario.trim().length < MINIMO_COMENTARIO;
  const nombre = (id: string | null) => (id ? nombres[id] ?? "Usuario" : "Sistema");

  const abrir = (a: AccionFlujo) => { setAccion(a); setComentario(""); setDecision(null); };
  const ejecutarAccion = () => {
    const a = accion;
    if (!a) return;
    void ejecutar(async () => {
      const estado = await transicion(sb, d.id, a, comentario, decision ?? undefined);
      setAccion(null);
      await recargar();
      return estado;
    }, `${ACCIONES_FLUJO.label(a)}: listo`);
  };

  const agregarComentario = () => ejecutar(async () => {
    await comentar(sb, { assessment_id: d.id, subject_revision_no: d.revision_no, body: nuevo });
    setNuevo("");
    await recargar();
  }, "Comentario agregado");

  const atender = (id: string, status: "atendida" | "descartada") => ejecutar(async () => {
    await atenderComentario(sb, id, status, sesion.userId);
    await recargar();
  }, status === "atendida" ? "Comentario atendido" : "Comentario descartado");

  const historial = [...exp.aprobaciones].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const comentarios = [...exp.comentarios].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <div>
      <Tarjeta titulo="Estado del diagnóstico"
        descripcion="Borrador → Enviado → En revisión → Revisado → Validado → Aprobado → Cerrado. La base revisa cada paso; si algo falta, lo explica.">
        <div className="mb-3 flex flex-wrap items-center gap-3 text-[13px]">
          <EstadoDiagnosticoBadge status={d.status} />
          <span className="text-pn-sub">Versión {d.revision_no} · desde {fechaCorta(d.revision_started_at)}</span>
          {revisor && <span className="text-pn-sub">· El proyecto tiene revisor asignado</span>}
        </div>

        {d.status === "borrador" && (pendientes.length ? (
          <Aviso>
            <div className="mb-1 font-semibold">Antes de enviar a revisión falta:</div>
            <ul className="list-disc pl-5">{pendientes.map((p) => <li key={p}>{p}</li>)}</ul>
          </Aviso>
        ) : (
          <div className="mb-3 flex items-center gap-2 text-[13px] text-green-800">
            <CheckCircle2 className="h-4 w-4" /> Listo para enviar a revisión.
          </div>
        ))}

        {acciones.length ? (
          <div className="flex flex-wrap gap-2">
            {acciones.map((a) => (
              <Button key={a} type="button" disabled={ocupado}
                className={`h-9 text-[13px] ${a === "rechazar" || a === "devolver" ? "bg-red-700 hover:bg-red-800" : "bg-pn-navy hover:bg-pn-navy/90"}`}
                onClick={() => abrir(a)}>{ACCIONES_FLUJO.label(a)}</Button>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-pn-sub">
            {["cerrado", "rechazado"].includes(d.status)
              ? "El diagnóstico ya no tiene pasos pendientes."
              : "No tienes acciones disponibles en este estado. Depende de tu función en el proyecto y de tus facultades."}
          </p>
        )}
      </Tarjeta>

      <Tarjeta titulo="Historial">
        {historial.length === 0 ? <Vacio texto="Sin movimientos todavía." /> : (
          <div className="-mx-4 overflow-x-auto">
            <table className="w-full text-[12px]">
              <Encabezados titulos={["Fecha", "Versión", "Acción", "Decisión", "Comentario", "Quién"]} />
              <tbody>
                {historial.map((r) => (
                  <tr key={r.id} className={fila}>
                    <td className={`${celda} whitespace-nowrap`}>{fechaCorta(r.created_at)}</td>
                    <td className={`${celda} tnum`}>{r.subject_revision_no}</td>
                    <td className={celda}>{ACCIONES_FLUJO.find((a) => a.id === r.action)?.label ?? ESTADOS_DIAGNOSTICO.label(r.action)}</td>
                    <td className={celda}>{r.decision ? DECISIONES_REVISION.label(r.decision) : "—"}</td>
                    <td className={celda}>{r.comments ?? "—"}</td>
                    <td className={celda}>{nombre(r.actor_id)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      <Tarjeta titulo="Comentarios de revisión">
        {puedeComentar(sesion) && (
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Textarea className="min-w-[260px] flex-1" rows={2} aria-label="Nuevo comentario" placeholder="Observación para quien elabora el diagnóstico"
              value={nuevo} onChange={(e) => setNuevo(e.target.value)} />
            <Button type="button" className="h-9 bg-pn-navy text-[13px]" disabled={ocupado || !nuevo.trim()} onClick={() => void agregarComentario()}>
              Agregar comentario
            </Button>
          </div>
        )}
        {comentarios.length === 0 ? <Vacio texto="Sin comentarios." /> : (
          <ul className="divide-y divide-pn-borde text-[13px]">
            {comentarios.map((c) => (
              <li key={c.id} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] text-pn-sub">
                    {nombre(c.author_id)} · {fechaCorta(c.created_at)} · versión {c.subject_revision_no} · {ESTADO_COMENTARIO[c.status] ?? c.status}
                  </span>
                  {c.status === "abierta" && (puedeComentar(sesion) || esAdmin(sesion) || funciones.length > 0) && (
                    <span className="flex gap-3">
                      <BotonLiga disabled={ocupado} onClick={() => void atender(c.id, "atendida")}>Marcar atendido</BotonLiga>
                      <BotonLiga disabled={ocupado} onClick={() => void atender(c.id, "descartada")}>Descartar</BotonLiga>
                    </span>
                  )}
                </div>
                <p className="mt-0.5 whitespace-pre-line text-pn-texto">{c.body}</p>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <AlertDialog open={!!accion} onOpenChange={(v) => { if (!v) setAccion(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{def?.label}</AlertDialogTitle>
            <AlertDialogDescription>
              {accion === "enviar" && pendientes.length
                ? "Hay pendientes: la base no dejará enviar hasta resolverlos."
                : accion === "reabrir"
                  ? "Se abre una versión nueva en borrador. La versión anterior queda en el historial."
                  : "El cambio queda registrado en el historial del diagnóstico."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {def?.pideDecision && (
            <Campo etiqueta="Decisión de la revisión">
              <ListaSimple etiqueta="Decisión de la revisión" valor={decision} opciones={DECISIONES_REVISION}
                onCambio={(v) => setDecision(v as typeof decision)} />
            </Campo>
          )}
          <Campo id="flujo-com" etiqueta={def?.pideComentario ? `Comentario (al menos ${MINIMO_COMENTARIO} letras)` : "Comentario (opcional)"}>
            <Textarea id="flujo-com" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} />
          </Campo>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button className="bg-pn-navy hover:bg-pn-navy/90" disabled={ocupado || comentarioCorto || (!!def?.pideDecision && !decision)}
              onClick={ejecutarAccion}>{def?.label}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
