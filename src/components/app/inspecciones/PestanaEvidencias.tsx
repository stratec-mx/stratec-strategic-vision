// Evidencias del diagnóstico: subir, ver (liga temporal), retirar con motivo y
// ligar a un hallazgo. La evidencia no se borra: se retira.
import { useEffect, useState } from "react";
import { ExternalLink, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  TIPOS_EVIDENCIA, fechaCorta, ligar, puedeDarSeguimiento, retirarEvidencia, subirEvidencia, urlEvidencia,
  type Evidencia,
} from "@/lib/mdesr";
import { BotonLiga, Campo, Encabezados, ListaSimple, celda, fila, useEjecutar, type PropsPestana } from "./comun";

function Miniatura({ ev, sb }: { ev: Evidencia; sb: PropsPestana["ctx"]["sb"] }) {
  const [url, setUrl] = useState<string | null>(null);
  const imagen = ev.mime_type.startsWith("image/") && ev.status === "activa";
  useEffect(() => {
    let vigente = true;
    if (!imagen) return;
    urlEvidencia(sb, ev.storage_path).then((u) => { if (vigente) setUrl(u); }).catch(() => undefined);
    return () => { vigente = false; };
  }, [sb, ev.storage_path, imagen]);
  if (!imagen) return <span className="text-[11px] text-pn-sub">{TIPOS_EVIDENCIA.label(ev.evidence_type)}</span>;
  return url
    ? <img src={url} alt={ev.description ?? ev.original_filename ?? "Evidencia"} className="h-12 w-16 rounded object-cover" />
    : <div className="h-12 w-16 rounded bg-pn-calido" />;
}

export function PestanaEvidencias({ exp, ctx, editable, recargar }: PropsPestana) {
  const { sb, sesion } = ctx;
  const { ejecutar, ocupado } = useEjecutar();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [tipo, setTipo] = useState<string>("foto");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [personales, setPersonales] = useState(false);
  const [retirar, setRetirar] = useState<Evidencia | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ligando, setLigando] = useState<Record<string, string | null>>({});
  const puedeRetirar = puedeDarSeguimiento(sesion);

  const evidencias = [...exp.evidencias].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const hallazgosDe = (id: string) => exp.hallazgoEvidencias.filter((l) => l.b === id)
    .map((l) => exp.hallazgos.find((h) => h.id === l.a)?.code).filter(Boolean);
  const deAccion = (id: string) => exp.accionEvidencias.some((l) => l.b === id);

  const subir = () => ejecutar(async () => {
    if (!archivo) return;
    await subirEvidencia(sb, {
      projectId: exp.diagnostico.project_id, assessmentId: exp.diagnostico.id, file: archivo,
      evidence_type: tipo as Evidencia["evidence_type"], description: descripcion, contains_personal_data: personales, captured_at: fecha || null,
    });
    setArchivo(null);
    setDescripcion("");
    setFecha("");
    setPersonales(false);
    await recargar();
  }, "Evidencia subida");

  const abrir = async (ev: Evidencia) => {
    try {
      window.open(await urlEvidencia(sb, ev.storage_path), "_blank", "noopener");
    } catch (e) {
      await ejecutar(async () => { throw e; });
    }
  };

  const ligarHallazgo = (ev: Evidencia) => ejecutar(async () => {
    const h = ligando[ev.id];
    if (!h) return;
    await ligar(sb, "finding_evidence", h, ev.id);
    setLigando({ ...ligando, [ev.id]: null });
    await recargar();
  }, "Evidencia ligada al hallazgo");

  return (
    <div>
      {editable && (
        <Tarjeta titulo="Subir evidencia" descripcion="Fotos, documentos o capturas del trabajo de campo. Se guardan en un almacén privado y se ven con una liga temporal.">
          <div className="grid gap-3 md:grid-cols-[1fr_180px_160px]">
            <Campo etiqueta="Archivo">
              <Input type="file" className="h-9" aria-label="Archivo de evidencia" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
            </Campo>
            <Campo etiqueta="Tipo">
              <ListaSimple etiqueta="Tipo de evidencia" valor={tipo} opciones={TIPOS_EVIDENCIA} onCambio={(v) => setTipo(v ?? "foto")} />
            </Campo>
            <Campo id="ev-fecha" etiqueta="Fecha de captura">
              <Input id="ev-fecha" type="date" className="h-9" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </Campo>
          </div>
          <Campo id="ev-desc" etiqueta="Descripción" className="mt-3">
            <Textarea id="ev-desc" rows={2} value={descripcion} placeholder="Qué muestra y dónde (sin nombres de personas)" onChange={(e) => setDescripcion(e.target.value)} />
          </Campo>
          <label className="mt-3 flex items-center gap-2 text-[13px]">
            <Checkbox checked={personales} onCheckedChange={(v) => setPersonales(!!v)} aria-label="Contiene datos personales" /> Contiene datos personales
          </label>
          <p className="mt-1 text-[12px] text-amber-800">Antes de subirla, recorta o borra rostros, placas, nombres y otros datos personales que no hagan falta.</p>
          <div className="mt-3 flex justify-end">
            <Button className="h-9 bg-pn-navy text-[13px]" disabled={ocupado || !archivo} onClick={() => void subir()}>
              <Upload className="mr-1 h-4 w-4" /> Subir evidencia
            </Button>
          </div>
        </Tarjeta>
      )}

      <Tarjeta titulo="Evidencias del diagnóstico">
        {evidencias.length === 0 ? <Vacio texto="Todavía no hay evidencias." /> : (
          <div className="-mx-4 overflow-x-auto">
            <table className="w-full text-[12px]">
              <Encabezados titulos={["Vista", "Archivo", "Tipo", "Fecha", "Datos personales", "Estado", "Hallazgos", ""]} />
              <tbody>
                {evidencias.map((ev) => (
                  <tr key={ev.id} className={`${fila} ${ev.status === "retirada" ? "opacity-60" : ""}`}>
                    <td className={celda}><Miniatura ev={ev} sb={sb} /></td>
                    <td className={celda}>
                      <div className="font-medium text-pn-texto">{ev.original_filename ?? "Archivo"}</div>
                      {ev.description && <div className="text-pn-sub">{ev.description}</div>}
                      {deAccion(ev.id) && <div className="text-[11px] text-pn-sub">Evidencia de cierre de una acción</div>}
                    </td>
                    <td className={celda}>{TIPOS_EVIDENCIA.label(ev.evidence_type)}</td>
                    <td className={`${celda} whitespace-nowrap`}>{fechaCorta(ev.captured_at ?? ev.created_at)}</td>
                    <td className={celda}>{ev.contains_personal_data ? <span className="font-semibold text-amber-800">Sí</span> : "No"}</td>
                    <td className={celda}>{ev.status === "activa" ? "Activa" : "Retirada"}</td>
                    <td className={celda}>
                      {hallazgosDe(ev.id).join(", ") || "—"}
                      {editable && ev.status === "activa" && ev.assessment_id && exp.hallazgos.length > 0 && (
                        <div className="mt-1 flex items-center gap-1">
                          <ListaSimple etiqueta={`Ligar ${ev.original_filename ?? "evidencia"} a hallazgo`} valor={ligando[ev.id] ?? null} vacio="Ligar a…" className="h-7 w-32 text-[11px]"
                            opciones={exp.hallazgos.filter((h) => !hallazgosDe(ev.id).includes(h.code)).map((h) => ({ id: h.id, label: h.code }))}
                            onCambio={(v) => setLigando({ ...ligando, [ev.id]: v })} />
                          <BotonLiga disabled={!ligando[ev.id] || ocupado} onClick={() => void ligarHallazgo(ev)}>Ligar</BotonLiga>
                        </div>
                      )}
                    </td>
                    <td className={`${celda} whitespace-nowrap`}>
                      {ev.status === "activa" && (
                        <>
                          <BotonLiga onClick={() => void abrir(ev)}><ExternalLink className="mr-0.5 inline h-3 w-3" />Ver</BotonLiga>
                          {puedeRetirar && <BotonLiga className="ml-3 !text-red-700" onClick={() => { setRetirar(ev); setMotivo(""); }}>Retirar</BotonLiga>}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      <AlertDialog open={!!retirar} onOpenChange={(v) => { if (!v) setRetirar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Retirar evidencia</AlertDialogTitle>
            <AlertDialogDescription>
              La evidencia no se borra: queda retirada con el motivo, para que la auditoría la conserve.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea rows={2} aria-label="Motivo del retiro" placeholder="Motivo (p. ej. contiene datos personales)" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button className="bg-red-700 hover:bg-red-800" disabled={ocupado || motivo.trim().length < 5}
              onClick={() => {
                const ev = retirar;
                if (!ev) return;
                void ejecutar(async () => { await retirarEvidencia(sb, ev.id, motivo); setRetirar(null); await recargar(); }, "Evidencia retirada");
              }}>Retirar</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

