// El diagnóstico elegido viaja en ?diagnostico= para poder compartir la liga
// y pasar entre Inspecciones, Riesgos y Tratamiento sin perderlo.
import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

export function useDiagnosticoEnUrl(): [string | null, (id: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const valor = params.get("diagnostico");
  const cambiar = useCallback((id: string | null) => {
    setParams((actual) => {
      const p = new URLSearchParams(actual);
      if (id) p.set("diagnostico", id);
      else p.delete("diagnostico");
      return p;
    });
  }, [setParams]);
  return [valor || null, cambiar];
}
