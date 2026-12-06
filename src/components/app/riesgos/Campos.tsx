// Campos de formulario con el estilo del panel (etiqueta 12 px y controles h-9).
import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const NINGUNO = "__ninguno__";

export const Campo = ({ id, etiqueta, ayuda, children }: { id?: string; etiqueta: string; ayuda?: ReactNode; children: ReactNode }) => (
  <div className="space-y-1">
    <Label htmlFor={id} className="text-[12px] text-pn-sub">{etiqueta}</Label>
    {children}
    {ayuda && <p className="text-[11px] text-pn-sub">{ayuda}</p>}
  </div>
);

/** Select de Radix con opción vacía opcional; `aria-label` = etiqueta. */
export function Lista<T extends string>(p: {
  etiqueta: string;
  valor: T | null;
  opciones: readonly { id: T; label: string }[];
  onCambio: (v: NoInfer<T> | null) => void;
  vacio?: string;
  deshabilitado?: boolean;
  ayuda?: ReactNode;
}) {
  return (
    <Campo etiqueta={p.etiqueta} ayuda={p.ayuda}>
      <Select value={p.valor ?? NINGUNO} disabled={p.deshabilitado}
        onValueChange={(v) => p.onCambio(v === NINGUNO ? null : (v as T))}>
        <SelectTrigger className="h-9 text-[13px]" aria-label={p.etiqueta}><SelectValue placeholder={p.vacio ?? "Elige una opción"} /></SelectTrigger>
        <SelectContent>
          {p.vacio !== undefined && <SelectItem value={NINGUNO}>{p.vacio}</SelectItem>}
          {p.opciones.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </Campo>
  );
}

export const BotonPrimario = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...p}
    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-pn-navy px-3.5 text-[13px] font-medium text-white hover:bg-pn-navy/90 disabled:opacity-50 ${p.className ?? ""}`}>
    {children}
  </button>
);
