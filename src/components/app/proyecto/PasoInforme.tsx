// Paso 6: informe. Crea el "Diagnóstico Integral de Seguridad" con los datos
// del diagnóstico elegido (lo mismo que "Traer del diagnóstico", incluidas las
// partes que no se revisaron y su motivo) y lista los documentos del proyecto.
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FilePlus2, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import type { ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import { cargarExpediente, type DiagnosticoResumen, type ProyectoVisible } from "@/lib/mdesr";
import { lineasNoRevisado } from "@/lib/mdesr/omisiones";
import { DIAGNOSTICO_INTEGRAL_ID, emptyDocumentData, findTemplate } from "@/lib/documentTemplates";
import { documentoConRegistroFotografico } from "@/lib/diagnosticoIntegralDoc";
import { fechaDeMomento } from "@/lib/proyectos";
import { folioSiguiente, type DocumentoProyecto } from "./informe";

const ESTADO_DOC: Record<string, string> = { draft: "Borrador", review: "En revisión", final: "Final", delivered: "Entregado" };

export function PasoInforme({
  ctx, proyecto, diag, documentos, puedeCrear, volver,
}: {
  ctx: ContextoMdesr; proyecto: ProyectoVisible; diag: DiagnosticoResumen | null; documentos: DocumentoProyecto[]; puedeCrear: boolean;
  /** Ruta de este paso: el editor del documento muestra "Volver al proyecto". */
  volver?: string;
}) {
  const rutaDoc = (docId: string) => `/app/documents/${docId}${volver ? `?${new URLSearchParams({ volver }).toString()}` : ""}`;
  const { toast } = useToast();
  const navigate = useNavigate();
  const [creando, setCreando] = useState(false);
  const delDiag = diag ? documentos.filter((d) => d.assessment === diag.id) : [];
  const otros = documentos.filter((d) => !diag || d.assessment !== diag.id);
  const noRevisado = lineasNoRevisado(diag?.integral_profile);

  const crear = async () => {
    const t = findTemplate(DIAGNOSTICO_INTEGRAL_ID);
    if (!t || !diag) return;
    setCreando(true);
    try {
      const exp = await cargarExpediente(ctx.sb, diag.id);
      const data = documentoConRegistroFotografico(exp, emptyDocumentData(t));
      const prev = await ctx.sb.from("documents").select("folio").like("folio", `${t.folioPrefix}-%`);
      const folio = folioSiguiente(t.folioPrefix, ((prev.data ?? []) as { folio: string }[]).map((x) => x.folio));
      const { data: fila, error } = await ctx.sb.from("documents")
        .insert({ folio, template: t.id, title: t.name, client_id: proyecto.client_id, data, owner_id: ctx.sesion.userId ?? null })
        .select("id").single();
      if (error || !fila) throw error ?? new Error("sin fila");
      toast({ title: `Documento ${folio} creado con los datos de ${diag.code}. Revisa y ajusta el texto antes de entregar.` });
      navigate(rutaDoc((fila as { id: string }).id));
    } catch {
      toast({ title: "No se pudo crear el documento. Intenta de nuevo o créalo en Documentos.", variant: "destructive" });
    } finally {
      setCreando(false);
    }
  };

  const lista = (docs: DocumentoProyecto[]) => (
    <ul className="divide-y divide-pn-borde">
      {docs.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
          <div className="min-w-0">
            <span className="font-mono text-[12px] text-pn-sub">{d.folio}</span>{" "}
            <span className="font-medium text-pn-texto">{d.title}</span>
            <div className="text-[12px] text-pn-sub">{ESTADO_DOC[d.status] ?? d.status} · actualizado el {fechaDeMomento(d.updated_at)}</div>
          </div>
          <Link to={rutaDoc(d.id)} className="text-[13px] font-semibold text-pn-navy hover:underline">Abrir</Link>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <Tarjeta titulo="Diagnóstico Integral de Seguridad"
        descripcion={diag
          ? `Documento para el cliente con la ficha, el PESTEL, los hallazgos, la matriz de riesgos y el plan de mejora de ${diag.code}. En un documento ya creado, «Traer del diagnóstico» actualiza las listas.`
          : "Primero crea el diagnóstico del proyecto (paso 3); el informe toma sus datos."}
        acciones={diag && puedeCrear ? (
          <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => void crear()} disabled={creando}>
            {creando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FilePlus2 className="mr-1 h-4 w-4" />}
            {delDiag.length ? "Crear otra versión del informe" : "Crear el informe con estos datos"}
          </Button>
        ) : undefined}>
        {noRevisado.length > 0 && (
          <div className="mb-3 text-[13px]">
            <div className="text-pn-sub">El informe dirá en «Alcance y método» lo que no se revisó:</div>
            <ul className="mt-1 list-disc pl-5 text-pn-texto">{noRevisado.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        )}
        {diag && delDiag.length === 0 && (
          <Vacio texto={puedeCrear
            ? "Todavía no hay informe de este diagnóstico."
            : "Todavía no hay informe de este diagnóstico. Lo crea el Administrador en Documentos."} />
        )}
        {delDiag.length > 0 && lista(delDiag)}
      </Tarjeta>

      <Tarjeta titulo="Otros documentos del cliente"
        descripcion="Entregables del mismo cliente que no están ligados a este diagnóstico. El archivo completo está en Documentos."
        acciones={<Link to="/app/documents" className="text-[13px] font-semibold text-pn-navy hover:underline">Ir a Documentos</Link>}>
        {otros.length === 0 ? <Vacio texto="Sin otros documentos." /> : lista(otros)}
      </Tarjeta>
    </>
  );
}
