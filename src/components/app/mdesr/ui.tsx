// Piezas visuales compartidas por Inspecciones, Riesgos y Tratamiento.
// Mismo estilo que Proyectos.tsx y el resto del panel.
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2, Lock } from "lucide-react";
import { ESTADOS_DIAGNOSTICO, colorNivel, etiquetaNivel, type Banda, type EstadoDiagnostico, type NivelRiesgo } from "@/lib/mdesr";

export const Aviso = ({ children, tono = "ambar" }: { children: ReactNode; tono?: "ambar" | "rojo" }) => (
  <div role="alert"
    className={`mb-4 rounded-lg border px-4 py-3 text-[13px] ${tono === "rojo"
      ? "border-red-200 bg-red-50 text-red-900"
      : "border-amber-200 bg-amber-50 text-amber-900"}`}>
    {children}
  </div>
);

export const Dato = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <div className="rounded-lg border border-pn-borde bg-white px-4 py-3">
    <div className="text-[12px] text-pn-sub">{titulo}</div>
    <div className="mt-0.5 text-[14px] font-medium text-pn-texto">{children}</div>
  </div>
);

export const BotonSecundario = ({ children, className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...p}
    className={`inline-flex h-9 items-center gap-1.5 rounded-md border border-pn-borde bg-white px-3.5 text-[13px] font-medium text-pn-texto hover:bg-pn-calido disabled:opacity-50 ${className}`}>
    {children}
  </button>
);

export const Cargando = ({ texto = "Cargando" }: { texto?: string }) => (
  <div className="flex items-center justify-center px-4 py-10 text-pn-sub">
    <Loader2 className="h-5 w-5 animate-spin" aria-label={texto} />
  </div>
);

export const Vacio = ({ texto }: { texto: string }) => (
  <div className="px-4 py-10 text-center text-[13px] text-pn-sub">{texto}</div>
);

export const Tarjeta = ({
  titulo, descripcion, acciones, children,
}: { titulo: string; descripcion?: ReactNode; acciones?: ReactNode; children: ReactNode }) => (
  <section className="mb-4 rounded-lg border border-pn-borde bg-white">
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-pn-borde px-4 py-3">
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold text-pn-texto">{titulo}</h3>
        {descripcion && <p className="mt-0.5 max-w-3xl text-[13px] text-pn-sub">{descripcion}</p>}
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
    <div className="px-4 py-3">{children}</div>
  </section>
);

export const EstadoDiagnosticoBadge = ({ status }: { status: EstadoDiagnostico | string }) => {
  const color = ESTADOS_DIAGNOSTICO.find((e) => e.id === status)?.color ?? "#667085";
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full border px-[9px] py-0.5 text-xs font-medium" style={{ color, borderColor: color }}>
      {ESTADOS_DIAGNOSTICO.label(status)}
    </span>
  );
};

export const NivelBadge = ({ nivel, bandas }: { nivel: NivelRiesgo | null | undefined; bandas?: Banda[] }) => {
  if (!nivel) return <span className="text-[12px] text-pn-sub">Sin evaluar</span>;
  const color = colorNivel(nivel, bandas);
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full px-[9px] py-0.5 text-xs font-semibold text-white" style={{ backgroundColor: color }}>
      {etiquetaNivel(nivel)}
    </span>
  );
};

export type ItemPestana = { id: string; label: string; oculto?: boolean };

export const Pestanas = ({ items, valor, onCambio }: { items: ItemPestana[]; valor: string; onCambio: (id: string) => void }) => (
  <div role="tablist" className="mb-4 flex flex-wrap gap-1 border-b border-pn-borde">
    {items.filter((i) => !i.oculto).map((i) => {
      const activa = i.id === valor;
      return (
        <button key={i.id} type="button" role="tab" aria-selected={activa} onClick={() => onCambio(i.id)}
          className={`-mb-px border-b-2 px-3 py-2 text-[13px] font-medium ${activa
            ? "border-pn-navy text-pn-navy"
            : "border-transparent text-pn-sub hover:text-pn-texto"}`}>
          {i.label}
        </button>
      );
    })}
  </div>
);

export const CandadoAviso = ({ motivo }: { motivo: string | null | undefined }) =>
  motivo ? (
    <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-pn-borde bg-pn-calido px-4 py-3 text-[13px] text-pn-texto">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-pn-acero" aria-hidden="true" />
      <span>{motivo}</span>
    </div>
  ) : null;
