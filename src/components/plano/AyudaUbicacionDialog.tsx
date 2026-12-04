// Ventana para activar la ubicación cuando está bloqueada: botón a la configuración del equipo (si el sistema lo permite) y pasos.
import { LocateFixed, Settings } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ayudaUbicacion, detectarEquipo } from "@/lib/plano/ayudaUbicacion";

export function AyudaUbicacionDialog({ abierto, cerrar, reintentar }: { abierto: boolean; cerrar: () => void; reintentar: () => void }) {
  const equipo = typeof navigator !== "undefined" ? detectarEquipo(navigator.userAgent, navigator.maxTouchPoints) : { sistema: "otro" as const, navegador: "otro" as const };
  const ayuda = ayudaUbicacion(equipo.sistema, equipo.navegador);
  return (
    <Dialog open={abierto} onOpenChange={(v) => !v && cerrar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[15px]">
            <LocateFixed className="h-4 w-4" /> Activa la ubicación
          </DialogTitle>
          <DialogDescription className="text-[13px]">La ubicación de este equipo está bloqueada. Actívala en dos lugares y vuelve a intentarlo.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 text-[13px] text-pn-texto">
          <div>
            <p className="mb-1 font-semibold">1 · En el equipo</p>
            {ayuda.enlace && (
              <a
                href={ayuda.enlace.url}
                className="mb-2 flex items-center justify-center gap-2 rounded-md bg-pn-navy px-4 py-2.5 font-medium text-white hover:no-underline"
              >
                <Settings className="h-4 w-4" /> {ayuda.enlace.texto}
              </a>
            )}
            <ol className="list-decimal space-y-0.5 pl-5 text-pn-sub">
              {ayuda.sistema.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </div>
          <div>
            <p className="mb-1 font-semibold">2 · En el navegador, para este sitio</p>
            <ol className="list-decimal space-y-0.5 pl-5 text-pn-sub">
              {ayuda.navegador.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </div>
          <button
            type="button"
            onClick={() => {
              cerrar();
              reintentar();
            }}
            className="flex items-center justify-center gap-2 rounded-md border border-pn-navy px-4 py-2.5 font-medium text-pn-navy hover:bg-pn-calido"
          >
            <LocateFixed className="h-4 w-4" /> Ya lo activé, volver a intentar
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
