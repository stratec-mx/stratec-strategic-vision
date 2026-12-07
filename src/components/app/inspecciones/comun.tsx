// Piezas comunes de las pestañas de Inspecciones y diagnósticos.
import { useCallback, useState, type ReactNode } from "react";
import { useToast } from "@/hooks/use-toast";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAyudaCampo } from "@/components/app/mdesr/ayudaCampo";
import type { ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { MdesrError, errorMdesr, type Expediente, type Sede } from "@/lib/mdesr";

/** Lo que recibe cada pestaña del diagnóstico. */
export interface PropsPestana {
  exp: Expediente;
  ctx: ContextoMdesr;
  /** Se puede cambiar el contenido (borrador, proyecto activo y función adecuada). */
  editable: boolean;
  /** Vuelve a leer el expediente desde la base. */
  recargar: () => Promise<void>;
  /** Cambia el expediente en memoria sin volver a leerlo. */
  actualizarExp: (fn: (e: Expediente) => Expediente) => void;
}

export const NINGUNO = "__ninguno__";

/** Mensaje en español de cualquier error. */
export const mensajeError = (e: unknown, porDefecto = "No se pudo completar la operación") =>
  e instanceof MdesrError ? e.message : errorMdesr(e as { code?: string; message?: string }, porDefecto);

/** Ejecuta una operación y avisa en un toast; devuelve true si salió bien. */
export function useEjecutar() {
  const { toast } = useToast();
  const [ocupado, setOcupado] = useState(false);
  const ejecutar = useCallback(async (fn: () => Promise<unknown>, exito?: string): Promise<boolean> => {
    setOcupado(true);
    try {
      await fn();
      if (exito) toast({ title: exito });
      return true;
    } catch (e) {
      toast({ title: mensajeError(e), variant: "destructive" });
      return false;
    } finally {
      setOcupado(false);
    }
  }, [toast]);
  return { ejecutar, ocupado };
}

export const Campo = ({ id, etiqueta, ayuda, children, className = "" }: {
  id?: string; etiqueta: string; ayuda?: ReactNode; children: ReactNode; className?: string;
}) => {
  const { ayudaId, hijo } = useAyudaCampo(ayuda, children);
  return (
    <div className={`space-y-1 ${className}`}>
      <Label htmlFor={id} className="text-[12px] text-pn-sub">{etiqueta}</Label>
      {hijo}
      {ayuda && <p id={ayudaId} className="text-[11px] text-pn-sub">{ayuda}</p>}
    </div>
  );
};

/** Leyenda para los campos que dependen de las columnas del script 15. */
export const Requiere15 = ({ activo }: { activo: boolean }) =>
  activo ? null : <span className="text-[11px] font-medium text-amber-800">Requiere el script 15</span>;

/** Lista desplegable sobre un catálogo { id, label }. */
export function ListaSimple({
  etiqueta, valor, onCambio, opciones, vacio, disabled, className = "h-9", "aria-describedby": describedBy,
}: {
  etiqueta: string; valor: string | null | undefined; onCambio: (v: string | null) => void;
  opciones: readonly { id: string; label: string }[]; vacio?: string; disabled?: boolean; className?: string;
  "aria-describedby"?: string;
}) {
  return (
    <Select value={valor ?? (vacio ? NINGUNO : undefined)} onValueChange={(v) => onCambio(v === NINGUNO ? null : v)} disabled={disabled}>
      <SelectTrigger className={className} aria-label={etiqueta} aria-describedby={describedBy}><SelectValue placeholder="Elige" /></SelectTrigger>
      <SelectContent>
        {vacio && <SelectItem value={NINGUNO}>{vacio}</SelectItem>}
        {opciones.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/** Sede donde se registran las áreas: la del diagnóstico, la principal o la primera. */
export const sedeDeTrabajo = (exp: Pick<Expediente, "sede" | "sedes">): Sede | null =>
  exp.sede ?? exp.sedes.find((s) => s.is_primary) ?? exp.sedes[0] ?? null;

const NUEVA = "__nueva__";

/** Área existente o una nueva (por nombre). */
export function CampoArea({
  exp, areaId, nueva, onCambio, disabled, "aria-describedby": describedBy,
}: {
  exp: Expediente; areaId: string | null; nueva: string;
  onCambio: (areaId: string | null, nueva: string) => void; disabled?: boolean; "aria-describedby"?: string;
}) {
  const sede = sedeDeTrabajo(exp);
  const areas = exp.areas.filter((a) => !sede || a.site_id === sede.id || exp.sedes.some((s) => s.id === a.site_id));
  const escribiendo = !areaId && nueva !== "";
  if (!sede) {
    return <p className="text-[12px] text-pn-sub">Agrega una sede en la pestaña Ficha para registrar áreas.</p>;
  }
  return (
    <div className="space-y-2">
      <Select value={areaId ?? (escribiendo ? NUEVA : NINGUNO)} disabled={disabled}
        onValueChange={(v) => onCambio(v === NINGUNO || v === NUEVA ? null : v, v === NUEVA ? " " : "")}>
        <SelectTrigger className="h-9" aria-label="Área" aria-describedby={describedBy}><SelectValue placeholder="Elige el área" /></SelectTrigger>
        <SelectContent>
          <SelectItem value={NINGUNO}>Sin área</SelectItem>
          {areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
          <SelectItem value={NUEVA}>Nueva área…</SelectItem>
        </SelectContent>
      </Select>
      {escribiendo && (
        <Input className="h-9" aria-label="Nombre del área nueva" placeholder={`Nombre del área en ${sede.name}`} value={nueva.trimStart()}
          onChange={(e) => onCambio(null, e.target.value || " ")} disabled={disabled} />
      )}
    </div>
  );
}

/** Diálogo de confirmación sencillo. */
export function Confirmar({
  abierto, titulo, descripcion, accion = "Confirmar", onConfirmar, onCerrar, peligro,
}: {
  abierto: boolean; titulo: string; descripcion: ReactNode; accion?: string;
  onConfirmar: () => void; onCerrar: () => void; peligro?: boolean;
}) {
  return (
    <AlertDialog open={abierto} onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descripcion}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction className={peligro ? "bg-red-700 hover:bg-red-800" : "bg-pn-navy hover:bg-pn-navy/90"} onClick={onConfirmar}>
            {accion}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Encabezado de tabla con el estilo del panel. */
export const Encabezados = ({ titulos }: { titulos: string[] }) => (
  <thead>
    <tr className="text-left text-[12px] text-pn-sub">
      {titulos.map((t) => <th key={t} className="whitespace-nowrap border-b border-pn-borde bg-pn-calido px-3 py-2.5">{t}</th>)}
    </tr>
  </thead>
);

export const celda = "px-3 py-2.5 align-top";
export const fila = "border-b border-pn-borde last:border-0";

/** Botón pequeño de texto para las tablas. */
export const BotonLiga = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...p} className={`text-[12px] font-semibold text-pn-navy hover:underline disabled:opacity-50 ${p.className ?? ""}`}>
    {children}
  </button>
);
