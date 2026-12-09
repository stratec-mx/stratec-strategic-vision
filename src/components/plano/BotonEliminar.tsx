// Botón rojo de eliminar bajo los de acercar y alejar (mapa y croquis), con confirmación.
import { Trash2 } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const AYUDA_ELIMINAR = "Selecciona un elemento para eliminarlo";

interface Props {
  /** Nombre de lo elegido ("Cámara 3"); null si no hay nada elegido (el botón queda deshabilitado). */
  nombre: string | null;
  /** Aviso extra en la confirmación (p. ej., que las fotos del diagnóstico se conservan). */
  aviso?: string;
  confirmando: boolean;
  setConfirmando: (v: boolean) => void;
  onEliminar: () => void;
  /** "mapa": botón cuadrado dentro del grupo de controles del mapa; "croquis": igual que los del croquis. */
  variante: "mapa" | "croquis";
}

export function BotonEliminar({ nombre, aviso, confirmando, setConfirmando, onEliminar, variante }: Props) {
  const activo = !!nombre;
  const etiqueta = activo ? `Eliminar ${nombre}` : AYUDA_ELIMINAR;
  return (
    <>
      <button
        type="button"
        aria-label={etiqueta}
        title={activo ? `${etiqueta} (Supr)` : AYUDA_ELIMINAR}
        disabled={!activo}
        onClick={() => setConfirmando(true)}
        className={
          variante === "mapa"
            ? "boton-eliminar-mapa flex items-center justify-center text-[#C0392B] disabled:cursor-not-allowed disabled:opacity-40"
            : "flex h-10 w-10 items-center justify-center rounded-md border border-pn-borde bg-white text-[#C0392B] shadow-sm disabled:cursor-not-allowed disabled:opacity-40 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        }
      >
        <Trash2 className="h-4 w-4" strokeWidth={2.25} aria-hidden />
      </button>
      <AlertDialog open={confirmando && activo} onOpenChange={(v) => setConfirmando(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar {nombre}?</AlertDialogTitle>
            <AlertDialogDescription>
              Podrás deshacerlo durante unos segundos.
              {aviso && <span className="mt-2 block">{aviso}</span>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-[#C0392B] hover:bg-[#A93226]" onClick={onEliminar}>
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
