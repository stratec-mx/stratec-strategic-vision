// Preferencias de vista del panel (menú contraído, apartados plegados…), recordadas en este navegador.
import { useCallback, useEffect, useState } from "react";

const PREFIJO = "stratec.panel.";

export function leerPreferencia<T>(clave: string, inicial: T): T {
  try {
    const v = localStorage.getItem(PREFIJO + clave);
    return v === null ? inicial : (JSON.parse(v) as T);
  } catch {
    return inicial;
  }
}

/** Como useState, pero el valor se guarda en localStorage y se comparte entre componentes con la misma clave. */
export function usePreferencia<T>(clave: string, inicial: T): [T, (v: T | ((anterior: T) => T)) => void] {
  const [valor, setValor] = useState<T>(() => leerPreferencia(clave, inicial));
  useEffect(() => {
    const alCambiar = (e: Event) => {
      const d = (e as CustomEvent<{ clave: string; valor: T }>).detail;
      if (d?.clave === clave) setValor(d.valor);
    };
    window.addEventListener("stratec-preferencia", alCambiar);
    return () => window.removeEventListener("stratec-preferencia", alCambiar);
  }, [clave]);
  const cambiar = useCallback(
    (v: T | ((anterior: T) => T)) => {
      const nuevo = typeof v === "function" ? (v as (a: T) => T)(leerPreferencia(clave, inicial)) : v;
      try {
        localStorage.setItem(PREFIJO + clave, JSON.stringify(nuevo));
      } catch {
        /* sin almacenamiento: vale solo en esta sesión */
      }
      setValor(nuevo);
      window.dispatchEvent(new CustomEvent("stratec-preferencia", { detail: { clave, valor: nuevo } }));
    },
    [clave, inicial],
  );
  return [valor, cambiar];
}
