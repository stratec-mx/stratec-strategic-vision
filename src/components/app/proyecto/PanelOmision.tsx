// Omitir o reactivar un paso o una parte del diagnóstico. Pide el motivo
// (al menos 5 letras), avisa si ya hay datos (no se borran) y deja registro
// de quién y cuándo. Se guarda en el diagnóstico elegido.
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { EyeOff, RotateCcw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { BotonSecundario } from "@/components/app/mdesr/ui";
import { cargarExpediente, errorMdesr, MdesrError, type DiagnosticoResumen } from "@/lib/mdesr";
import { OMISIONES, hayDatosEn, omisionesDe, type ClaveOmision } from "@/lib/mdesr/omisiones";
import { motivoValido } from "@/lib/responsables";
import { fechaDeMomento } from "@/lib/proyectos";
import { rutaPaso } from "@/lib/proyectoPasos";
import { bloqueoOmision, guardarOmision } from "./omitir";

/** Qué hacer en lugar de omitir cuando no se puede (liga al paso que corresponde). */
export function AlternativaOmision({ clave, diag, proyectoId }: { clave: ClaveOmision; diag: DiagnosticoResumen | null; proyectoId: string }) {
  const liga = "font-semibold text-pn-navy hover:underline";
  if (!diag) {
    return <p className="mt-1 text-[12px] text-pn-sub"><Link to={rutaPaso(proyectoId, "diagnostico")} className={liga}>Crea primero el diagnóstico en el paso 3</Link>.</p>;
  }
  if (diag.status !== "borrador" && (clave === "tratamiento" || clave === "seguimiento")) {
    const fase = clave === "tratamiento" ? 7 : 8;
    return (
      <p className="mt-1 text-[12px] text-pn-sub">
        También puedes marcar la fase {fase} como «No aplica» con su motivo en el{" "}
        <Link to={rutaPaso(proyectoId, "datos", diag.id)} className={liga}>paso 1 (Fases M-DESR)</Link>; el informe ya emitido no cambia.
      </p>
    );
  }
  return null;
}

export interface PropsOmision {
  ctx: ContextoMdesr;
  clave: ClaveOmision;
  /** Diagnóstico elegido (ahí se guarda la omisión). */
  diag: DiagnosticoResumen | null;
  proyectoId: string;
  /** El diagnóstico se puede cambiar (borrador, proyecto activo y función). */
  editable: boolean;
  /** Si no se puede, por qué. */
  motivoBloqueo?: string | null;
  puedeFases: boolean;
  /** Inmuebles del proyecto (para avisar que hay datos al omitir el paso 2). */
  inmuebles?: number;
  /** El proyecto tiene más de un diagnóstico: las fases (que son del proyecto) no se cambian. */
  variosDiagnosticos?: boolean;
  /** En la lista compacta el motivo del bloqueo se muestra una vez arriba; aquí va su id. */
  idBloqueo?: string;
  /** Texto del botón (por omisión: "Omitir este paso"). */
  etiqueta?: string;
  /** Dentro de una lista (sin marco propio). */
  compacto?: boolean;
  alCambiar: () => void | Promise<void>;
}

export function PanelOmision(p: PropsOmision) {
  const { ctx, clave, diag, editable, motivoBloqueo, alCambiar } = p;
  const { toast } = useToast();
  const def = OMISIONES[clave];
  const registro = omisionesDe(diag?.integral_profile)[clave] ?? null;
  const [abierto, setAbierto] = useState<"omitir" | "reactivar" | null>(null);
  const [motivo, setMotivo] = useState("");
  const [conDatos, setConDatos] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const idPropio = useId();
  const bloqueo = bloqueoOmision(ctx, diag, editable, motivoBloqueo);
  const idDescr = bloqueo ? (p.compacto && p.idBloqueo ? p.idBloqueo : `${idPropio}-bloqueo`) : undefined;
  const marcaFases = p.puedeFases && !p.variosDiagnosticos && def.fases.length > 0;

  const abrirOmitir = async () => {
    setMotivo("");
    setConDatos(clave === "riesgos" ? (diag?.escenarios ?? 0) > 0 : (p.inmuebles ?? 0) > 0);
    setAbierto("omitir");
    if (!diag) return;
    try {
      const exp = await cargarExpediente(ctx.sb, diag.id);
      setConDatos(hayDatosEn(exp, clave, p.inmuebles ?? 0));
    } catch {
      /* Sin la lectura completa se queda el aviso con lo que se sabe. */
    }
  };

  const confirmar = async () => {
    if (!diag) return;
    const reactivar = abierto === "reactivar";
    if (!reactivar && !motivoValido(motivo)) { toast({ title: "Escribe el motivo (al menos 5 letras).", variant: "destructive" }); return; }
    setOcupado(true);
    try {
      const fases = await guardarOmision(ctx.sb, ctx.extras, {
        diagnosticoId: diag.id, proyectoId: p.proyectoId, clave, motivo: reactivar ? null : motivo, por: ctx.sesion.userId ?? null,
        puedeFases: marcaFases,
      });
      const extra = fases.length
        ? ` Fase${fases.length > 1 ? "s" : ""} ${fases.join(" y ")}: ${reactivar ? "de vuelta a su estado anterior" : "No aplica"}.`
        : "";
      toast({ title: reactivar ? `${def.label}: reactivado.${extra}` : `${def.label}: omitido.${extra}` });
      setAbierto(null);
      await alCambiar();
    } catch (e) {
      toast({ title: e instanceof MdesrError || e instanceof Error ? e.message : errorMdesr(e as { message?: string }, "No se pudo guardar"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  const quien = registro?.por ? ctx.nombres[registro.por] ?? "Usuario" : null;

  return (
    <div className={p.compacto
      ? "border-b border-pn-borde py-2.5 text-[13px] last:border-0"
      : "mb-4 rounded-lg border border-pn-borde bg-white px-4 py-3 text-[13px]"}>
      {registro ? (
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="font-semibold text-pn-texto">{def.label}: omitido</div>
            <div className="text-pn-texto">Motivo: {registro.motivo}</div>
            <div className="text-[12px] text-pn-sub">
              {[quien && `Por ${quien}`, registro.fecha && fechaDeMomento(registro.fecha)].filter(Boolean).join(" · ")}
              {" · "}Lo capturado se conserva. En el informe aparece como «No se revisó».
              {(clave === "prevencion_perdidas" || clave === "proteccion_civil") && " Sus preguntas siguen en Cuestionario; el informe dirá que esta parte no se revisó."}
            </div>
          </div>
          <BotonSecundario onClick={() => setAbierto("reactivar")} disabled={!!bloqueo} title={bloqueo ?? undefined}
            aria-label={`Reactivar ${def.label}`} aria-describedby={idDescr}>
            <RotateCcw className="h-3.5 w-3.5" /> Reactivar
          </BotonSecundario>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-pn-sub">
            {p.compacto
              ? <><span className="font-medium text-pn-texto">{def.label}</span>: se revisa.</>
              : `¿${def.label} no aplica en este proyecto? Puedes omitirlo con un motivo y reactivarlo cuando quieras.`}
          </span>
          <BotonSecundario onClick={() => void abrirOmitir()} disabled={!!bloqueo} title={bloqueo ?? undefined}
            aria-label={p.etiqueta ? undefined : `Omitir este paso: ${def.label}`} aria-describedby={idDescr}>
            <EyeOff className="h-3.5 w-3.5" /> {p.etiqueta ?? "Omitir este paso"}
          </BotonSecundario>
        </div>
      )}
      {bloqueo && !p.compacto && <p id={idDescr} className="mt-1 text-[12px] text-pn-sub">{bloqueo}</p>}
      {bloqueo && !p.compacto && <AlternativaOmision clave={clave} diag={diag} proyectoId={p.proyectoId} />}

      <AlertDialog open={!!abierto} onOpenChange={(v) => { if (!v) setAbierto(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{abierto === "reactivar" ? `¿Reactivar ${def.label}?` : `¿Omitir ${def.label}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {abierto === "reactivar"
                ? "Vuelve a contar como parte del trabajo y deja de aparecer como «No se revisó» en el informe."
                : `Queda registrado quién lo omitió y cuándo, y el motivo aparece en el informe como «No se revisó». No se borra nada y puedes reactivarlo después.${
                  marcaFases ? ` La${def.fases.length > 1 ? "s fases" : " fase"} ${def.fases.join(" y ")} queda${def.fases.length > 1 ? "n" : ""} en «No aplica» con el mismo motivo, salvo si ya está${def.fases.length > 1 ? "n" : ""} completada${def.fases.length > 1 ? "s" : ""}; al reactivar regresa${def.fases.length > 1 ? "n" : ""} a su estado anterior.` : ""}${
                  p.puedeFases && p.variosDiagnosticos && def.fases.length ? " El proyecto tiene varios diagnósticos: sus fases no se cambian aquí; márcalas en el paso 1 si corresponde." : ""}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {abierto === "omitir" && (
            <div className="space-y-2">
              {conDatos && (
                <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                  Ya hay datos capturados en esta parte. Se conservan: no se borra nada y vuelven a usarse si la reactivas.
                </p>
              )}
              <Label htmlFor={`motivo-${clave}`} className="text-[12px] text-pn-sub">Motivo</Label>
              <Textarea id={`motivo-${clave}`} value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3}
                placeholder={`Por ejemplo: ${def.ejemplo}`} />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={ocupado || (abierto === "omitir" && !motivoValido(motivo))}
              onClick={(e) => { e.preventDefault(); void confirmar(); }}>
              {abierto === "reactivar" ? "Reactivar" : "Omitir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
