// Pantalla ancha (computadora, desde 1024 px, el "lg" de Tailwind): el panel va a un costado; si no, en un cajón inferior.
import { useEffect, useState } from "react";

const CONSULTA = "(min-width: 1024px)";

export function useEsAncho(): boolean {
  const [ancho, setAncho] = useState(() => typeof window === "undefined" || !window.matchMedia || window.matchMedia(CONSULTA).matches);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mql = window.matchMedia(CONSULTA);
    const alCambiar = () => setAncho(mql.matches);
    mql.addEventListener("change", alCambiar);
    alCambiar();
    return () => mql.removeEventListener("change", alCambiar);
  }, []);
  return ancho;
}
