// Cuando el diagnóstico no está en borrador, su contenido no se puede cambiar.
// Aquí se dice por qué y, si la persona puede, se ofrece regresarlo a borrador
// con la misma transición del Flujo (Abrir corrección o Reabrir como versión nueva).
import { useState } from "react";
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { BotonSecundario } from "@/components/app/mdesr/ui";
import {
  ACCIONES_FLUJO, ESTADOS_DIAGNOSTICO, MINIMO_COMENTARIO, MdesrError, accionesFlujo, errorMdesr, puedeDarSeguimiento, transicion,
  type AccionFlujo, type DiagnosticoResumen, type ProyectoVisible,
} from "@/lib/mdesr";
import { rutaPaso, type IdPaso } from "@/lib/proyectoPasos";

const A_BORRADOR: AccionFlujo[] = ["corregir", "reabrir"];

export function CandadoPaso({ ctx, diag, proyecto, paso, alCambiar }: {
  ctx: ContextoMdesr; diag: DiagnosticoResumen | null; proyecto: ProyectoVisible | null; paso?: IdPaso; alCambiar: () => void | Promise<void>;
}) {
  const { toast } = useToast();
  const [accion, setAccion] = useState<AccionFlujo | null>(null);
  const [comentario, setComentario] = useState("");
  const [ocupado, setOcupado] = useState(false);
  if (!diag || diag.status === "borrador") return null;

  const final = diag.status === "cerrado" || diag.status === "rechazado";
  const acciones = final ? [] : accionesFlujo(ctx.sesion, ctx.funciones[diag.project_id] ?? [], diag, false).filter((a) => A_BORRADOR.includes(a));
  const def = accion ? ACCIONES_FLUJO.find((a) => a.id === accion) : null;
  const corto = !!def?.pideComentario && comentario.trim().length < MINIMO_COMENTARIO;
  // En el paso 5 el seguimiento sigue abierto tras la aprobación: regresar a borrador es secundario.
  const seguimiento = paso === "tratamiento" && puedeDarSeguimiento(ctx.sesion);

  const ejecutar = async () => {
    if (!accion) return;
    setOcupado(true);
    try {
      await transicion(ctx.sb, diag.id, accion, comentario);
      toast({ title: "El diagnóstico regresó a borrador: ya puedes editarlo." });
      setAccion(null);
      await alCambiar();
    } catch (e) {
      toast({ title: e instanceof MdesrError ? e.message : errorMdesr(e as { message?: string }, "No se pudo cambiar el estado"), variant: "destructive" });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div role="status" className="mb-4 rounded-lg border border-pn-borde bg-pn-calido px-4 py-3 text-[13px] text-pn-texto">
      <div className="flex items-start gap-2">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-pn-acero" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-2">
          {seguimiento ? (
            <>
              <p>
                El diagnóstico {diag.code} está {ESTADOS_DIAGNOSTICO.label(diag.status)}: los tratamientos y las recomendaciones quedan en solo lectura.
                Las acciones, los indicadores y las revisiones de seguimiento sí se pueden actualizar
                {proyecto && proyecto.status !== "activo" ? " (si el proyecto está Activo)" : ""}.
              </p>
              {!final && acciones.length > 0 && <p className="text-pn-sub">Para cambiar tratamientos o recomendaciones, regrésalo a borrador:</p>}
            </>
          ) : (
            <p>
              El diagnóstico {diag.code} está {ESTADOS_DIAGNOSTICO.label(diag.status)}: su contenido queda en solo lectura en los pasos 3 a 5
              {proyecto && proyecto.status !== "activo" ? " (además, el proyecto no está Activo)" : ""}.
              {final ? " Ya no admite cambios." : " Para editar, modificar o agregar algo, regrésalo a borrador."}
            </p>
          )}
          {!final && acciones.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {acciones.map((a) => (
                <BotonSecundario key={a} onClick={() => { setComentario(""); setAccion(a); }}>
                  {a === "corregir" ? "Abrir corrección (regresa a borrador)" : "Reabrir como versión nueva (regresa a borrador)"}
                </BotonSecundario>
              ))}
            </div>
          )}
          {!final && acciones.length === 0 && !seguimiento && (
            <p className="text-pn-sub">
              Tu usuario no puede regresarlo a borrador: lo hacen el elaborador o el consultor validador del proyecto
              (y el Administrador) desde <Link to={rutaPaso(diag.project_id, "diagnostico", diag.id, { pestana: "flujo" })} className="font-semibold text-pn-navy hover:underline">Flujo</Link>.
            </p>
          )}
        </div>
      </div>

      <AlertDialog open={!!accion} onOpenChange={(v) => { if (!v) setAccion(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{def?.label}</AlertDialogTitle>
            <AlertDialogDescription>
              {accion === "reabrir"
                ? "Se abre una versión nueva del diagnóstico en borrador. La versión anterior queda en el historial del flujo."
                : "El diagnóstico devuelto regresa a borrador para hacer las correcciones."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {def?.pideComentario && (
            <div className="space-y-1">
              <Label htmlFor="comentario-borrador" className="text-[12px] text-pn-sub">Motivo (al menos {MINIMO_COMENTARIO} letras)</Label>
              <Textarea id="comentario-borrador" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={ocupado || corto} onClick={(e) => { e.preventDefault(); void ejecutar(); }}>
              {def?.label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
