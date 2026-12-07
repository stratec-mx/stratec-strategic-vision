// Editor del apartado "Registro fotográfico" del Diagnóstico Integral: por
// hallazgo, las fotos de antes y después traídas del diagnóstico, con una
// casilla por foto para elegir cuáles van al PDF. Solo guarda ids y leyendas.
import { useEffect, useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { BUCKET_EVIDENCIAS, clienteMdesr } from "@/lib/mdesr";
import { LEVEL_RGB, SEVERITY_LABEL, SEVERITY_TO_LEVEL, type DocumentData, type PhotoItem, type PhotoLogEntry } from "@/lib/documentTemplates";
import { TEXTO_PENDIENTE, leyendaFoto } from "@/lib/registroFotograficoPdf";

type Patch = (fn: (d: DocumentData) => DocumentData) => void;
const rgb = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;

/** URLs firmadas (10 minutos) de las fotos del registro, para las miniaturas. */
function useMiniaturas(ids: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const clave = ids.join(",");
  useEffect(() => {
    let vigente = true;
    const lista = clave ? clave.split(",") : [];
    if (!lista.length) return;
    (async () => {
      try {
        const sb = clienteMdesr();
        const { data } = await sb.from("evidence").select("id, storage_path").in("id", lista);
        const filas = (data ?? []) as { id: string; storage_path: string }[];
        if (!filas.length) return;
        const { data: firmadas } = await sb.storage.from(BUCKET_EVIDENCIAS).createSignedUrls(filas.map((f) => f.storage_path), 600);
        const porRuta = new Map((firmadas ?? []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
        const out: Record<string, string> = {};
        filas.forEach((f) => { const u = porRuta.get(f.storage_path); if (u) out[f.id] = u; });
        if (vigente) setUrls(out);
      } catch {
        // Sin miniaturas: la lista sigue funcionando.
      }
    })();
    return () => { vigente = false; };
  }, [clave]);
  return urls;
}

function Foto({ p, url, onToggle }: { p: PhotoItem; url?: string; onToggle: (v: boolean) => void }) {
  const texto = leyendaFoto(p) || "Sin descripción";
  return (
    <label className={`flex gap-2 border p-2 cursor-pointer ${p.include ? "border-navy bg-secondary/40" : "border-border opacity-60"}`}>
      <Checkbox checked={p.include} onCheckedChange={(v) => onToggle(v === true)} aria-label={`Incluir foto: ${texto}`} className="mt-0.5" />
      {url
        ? <img src={url} alt={p.caption || "Foto de evidencia"} className="h-16 w-20 object-cover shrink-0" />
        : <div className="h-16 w-20 bg-secondary shrink-0" />}
      <span className="text-xs text-steel min-w-0 break-words">{texto}</span>
    </label>
  );
}

export function RegistroFotograficoEditor({ data, patch }: { data: DocumentData; patch: Patch }) {
  const log = useMemo(() => data.photoLog ?? [], [data.photoLog]);
  const ids = useMemo(() => log.flatMap((e) => [...e.before, ...e.after].map((p) => p.evidenceId)), [log]);
  const urls = useMiniaturas(ids);

  const cambiar = (fn: (p: PhotoItem) => PhotoItem, filtro: (e: PhotoLogEntry, p: PhotoItem) => boolean) =>
    patch((d) => ({
      ...d,
      photoLog: (d.photoLog ?? []).map((e) => ({
        ...e,
        before: e.before.map((p) => (filtro(e, p) ? fn(p) : p)),
        after: e.after.map((p) => (filtro(e, p) ? fn(p) : p)),
      })),
    }));
  const toggle = (id: string, v: boolean) => cambiar((p) => ({ ...p, include: v }), (_e, p) => p.evidenceId === id);
  const todas = (v: boolean) => cambiar((p) => ({ ...p, include: v }), () => true);

  if (!log.length) {
    return (
      <p className="text-xs text-steel">
        Sin fotos. Usa «Traer del diagnóstico» en la ficha técnica para traer las fotos de los hallazgos (antes) y del cierre de sus acciones (después).
      </p>
    );
  }
  const elegidas = log.reduce((n, e) => n + [...e.before, ...e.after].filter((p) => p.include).length, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-steel">{elegidas} de {ids.length} fotos van al documento. No se traen fotos retiradas ni con datos personales.</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="rounded-none h-8 text-xs" onClick={() => todas(true)}>Todas</Button>
          <Button type="button" variant="outline" className="rounded-none h-8 text-xs" onClick={() => todas(false)}>Ninguna</Button>
        </div>
      </div>
      {log.map((e) => (
        <div key={e.findingId} className="border border-border p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-navy">
              <span className="font-mono font-semibold mr-2">{e.code}</span>{e.title}
            </div>
            <span className="text-[10px] uppercase tracking-wider text-white px-2 py-0.5" style={{ background: rgb(LEVEL_RGB[SEVERITY_TO_LEVEL[e.severity]]) }}>
              Riesgo {SEVERITY_LABEL[e.severity].toLowerCase()}
            </span>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-steel">Antes</div>
              {e.before.length
                ? e.before.map((p) => <Foto key={p.evidenceId} p={p} url={urls[p.evidenceId]} onToggle={(v) => toggle(p.evidenceId, v)} />)
                : <p className="text-xs text-steel">Sin foto previa.</p>}
            </div>
            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-steel">Después</div>
              {e.after.length
                ? e.after.map((p) => <Foto key={p.evidenceId} p={p} url={urls[p.evidenceId]} onToggle={(v) => toggle(p.evidenceId, v)} />)
                : <p className="text-xs text-steel">{TEXTO_PENDIENTE}.</p>}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
