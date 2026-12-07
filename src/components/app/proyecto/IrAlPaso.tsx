// Ligas viejas (/app/inspecciones, /app/riesgos y /app/tratamiento con
// ?diagnostico=): busca el proyecto del diagnóstico y abre el paso que toca
// dentro del proyecto, sin perder el diagnóstico elegido.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Aviso, Cargando } from "@/components/app/mdesr/ui";
import { clienteMdesr, errorMdesr } from "@/lib/mdesr";
import { PASO_DE_MODULO, rutaPaso } from "@/lib/proyectoPasos";

export function IrAlPaso({ modulo, diagnosticoId }: { modulo: keyof typeof PASO_DE_MODULO; diagnosticoId: string }) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data, error: e } = await clienteMdesr().from("assessments").select("project_id").eq("id", diagnosticoId).limit(1);
      if (!vivo) return;
      const proyecto = (data as { project_id: string }[] | null)?.[0]?.project_id;
      if (e || !proyecto) {
        setError(e ? errorMdesr(e, "No se pudo abrir el diagnóstico") : "No se encontró el diagnóstico o no tienes acceso a él.");
        return;
      }
      navigate(rutaPaso(proyecto, PASO_DE_MODULO[modulo], diagnosticoId), { replace: true });
    })();
    return () => { vivo = false; };
  }, [diagnosticoId, modulo, navigate]);

  if (!error) return <Cargando texto="Abriendo el proyecto" />;
  return (
    <Aviso tono="rojo">
      {error} <Link to="/app/proyectos" className="font-semibold underline">Ir a Proyectos</Link>
    </Aviso>
  );
}
