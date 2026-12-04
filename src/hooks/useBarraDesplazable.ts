// Barra horizontal de botones que se recorre con la rueda del ratón o arrastrándola con el cursor
// (con el dedo ya se desliza sola). Un arrastre no cuenta como clic en el botón donde empezó.
import { useEffect, useRef } from "react";

export function useBarraDesplazable<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rueda = (e: WheelEvent) => {
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0 || e.ctrlKey) return;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      // En el borde deja que la página siga bajando.
      if (!d || (d < 0 && el.scrollLeft <= 0) || (d > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft += d;
    };
    let ini: { x: number; left: number; movio: boolean } | null = null;
    const bajar = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth) return;
      if ((e.target as HTMLElement).closest("select, input, textarea")) return;
      ini = { x: e.clientX, left: el.scrollLeft, movio: false };
    };
    const mover = (e: PointerEvent) => {
      if (!ini) return;
      const dx = e.clientX - ini.x;
      if (!ini.movio) {
        if (Math.abs(dx) < 5) return;
        ini.movio = true;
        el.style.cursor = "grabbing";
        el.style.userSelect = "none";
      }
      el.scrollLeft = ini.left - dx;
    };
    const anularClic = (c: MouseEvent) => {
      c.stopPropagation();
      c.preventDefault();
    };
    const subir = () => {
      if (ini?.movio) {
        el.addEventListener("click", anularClic, { capture: true, once: true });
        setTimeout(() => el.removeEventListener("click", anularClic, { capture: true }), 0);
      }
      ini = null;
      el.style.cursor = "";
      el.style.userSelect = "";
    };
    el.addEventListener("wheel", rueda, { passive: false });
    el.addEventListener("pointerdown", bajar);
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", subir);
    window.addEventListener("pointercancel", subir);
    return () => {
      el.removeEventListener("wheel", rueda);
      el.removeEventListener("pointerdown", bajar);
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", subir);
      window.removeEventListener("pointercancel", subir);
    };
  }, []);
  return ref;
}
