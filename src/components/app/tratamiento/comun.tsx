// Piezas comunes de la pantalla Planes de tratamiento.
import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { useAyudaCampo } from "@/components/app/mdesr/ayudaCampo";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";



export const Campo = ({ etiqueta, htmlFor, ayuda, children }: { etiqueta: string; htmlFor?: string; ayuda?: ReactNode; children: ReactNode }) => {
  const { ayudaId, hijo } = useAyudaCampo(ayuda, children);
  return (
    <div className="space-y-1">
      <Label htmlFor={htmlFor} className="text-[12px] text-pn-sub">{etiqueta}</Label>
      {hijo}
      {ayuda && <p id={ayudaId} className="text-[11px] text-pn-sub">{ayuda}</p>}
    </div>
  );
};


/** Select de shadcn para catálogos { id, label }. `vacio` agrega una opción "sin valor". */
export function Lista<T extends string>(p: {
  etiqueta: string; valor: T | "" | null | undefined; opciones: readonly { id: string; label: string }[];
  onCambio: (v: T | "") => void; vacio?: string; deshabilitado?: boolean; className?: string;
  "aria-describedby"?: string;
}) {
  const NADA = "__nada__";
  return (
    <Select value={p.valor ? p.valor : p.vacio ? NADA : undefined} disabled={p.deshabilitado}
      onValueChange={(v) => p.onCambio(v === NADA ? "" : (v as T))}>
      <SelectTrigger className={`h-9 ${p.className ?? ""}`} aria-label={p.etiqueta} aria-describedby={p["aria-describedby"]}><SelectValue placeholder="Elige" /></SelectTrigger>
      <SelectContent>
        {p.vacio && <SelectItem value={NADA}>{p.vacio}</SelectItem>}
        {p.opciones.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export const Th = ({ columnas }: { columnas: string[] }) => (
  <thead>
    <tr className="text-left text-[12px] text-pn-sub">
      {columnas.map((t, i) => <th key={`${t}-${i}`} className="border-b border-pn-borde bg-pn-calido px-3 py-2.5 font-medium">{t}</th>)}
    </tr>
  </thead>
);

export const Barra = ({ pct }: { pct: number }) => (
  <div className="flex items-center gap-2">
    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-pn-calido" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance">
      <div className="h-full bg-pn-navy" style={{ width: `${pct}%` }} />
    </div>
    <span className="tnum text-[12px] text-pn-sub">{pct}%</span>
  </div>
);

export const Etiqueta = ({ children, tono = "gris" }: { children: ReactNode; tono?: "gris" | "rojo" | "ambar" | "verde" }) => {
  const clases = {
    gris: "border-pn-borde text-pn-sub",
    rojo: "border-red-300 text-red-700",
    ambar: "border-amber-300 text-amber-800",
    verde: "border-emerald-300 text-emerald-700",
  }[tono];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${clases}`}>{children}</span>;
};

/** Botón pequeño de texto para acciones en tablas. */
export const BotonTexto = ({ children, peligro, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { peligro?: boolean }) => (
  <button type="button" {...p}
    className={`text-[12px] font-semibold hover:underline disabled:opacity-50 ${peligro ? "text-red-700" : "text-pn-navy"}`}>
    {children}
  </button>
);

/** Confirmación de borrado. `bloqueo` explica por qué no se puede y desactiva el botón. */
export function ConfirmarBorrado(p: {
  abierto: boolean; titulo: string; descripcion: ReactNode; bloqueo?: string | null;
  onCerrar: () => void; onConfirmar: () => Promise<void>;
}) {
  const [trabajando, setTrabajando] = useState(false);
  return (
    <AlertDialog open={p.abierto} onOpenChange={(v) => { if (!v) p.onCerrar(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{p.titulo}</AlertDialogTitle>
          <AlertDialogDescription>{p.bloqueo ?? p.descripcion}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          {!p.bloqueo && (
            <AlertDialogAction disabled={trabajando} className="bg-red-700 hover:bg-red-700/90"
              onClick={async (e) => {
                e.preventDefault();
                setTrabajando(true);
                try { await p.onConfirmar(); } finally { setTrabajando(false); }
              }}>
              Borrar
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

