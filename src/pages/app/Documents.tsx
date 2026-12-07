import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PageHeader } from "@/components/app/PageHeader";
import { VolverAlProyecto } from "@/components/app/proyecto/VolverAlProyecto";
import { PdfPreviewDialog, type PdfPreview } from "@/components/app/PdfPreviewDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { describeDbError } from "@/lib/dbErrors";
import { ArrowLeft, Eye, FilePlus2, FileStack, Loader2, Plus, Trash2, Check, AlertTriangle, Pencil, MapPinned } from "lucide-react";
import {
  DOCUMENT_TEMPLATES, findTemplate, emptyDocumentData, normalizeDocumentData,
  newFinding, newRisk, newAction, riskScore, riskLevel, bloqueVisible, numeraEnTitulo, numerarApartados,
  SEVERITY_LABEL, PRIORITY_LABEL, TERM_LABEL, VERDICT_LABEL, RISK_LEVEL_LABEL, LEVEL_RGB, PROBABILITY_LABEL, IMPACT_LABEL,
  type DocumentData, type DocumentTemplate, type Finding, type Risk, type Action, type Severity, type Priority, type Term, type Verdict,
} from "@/lib/documentTemplates";
import { previewDocumentPdf } from "@/lib/documentPdf";
import { cargar as cargarInmuebles } from "@/lib/plano/inmuebles";
import { descripcionDesdePlano, fusionarHallazgos, hallazgosDesdePlano, tipoPlanoPara, ubicacionDesdePlano } from "@/lib/plano/aDocumento";
import { agregarAnexoPlano } from "@/lib/plano/planoPdf";
import { PipcBloque, PipcDatos } from "@/components/app/pipc/PipcEditor";
import {
  AccionIntegralCampos, FichaIntegralEditor, HallazgoIntegral, PestelEditor, RiesgoIntegralCampos, TraerDelDiagnostico,
} from "@/components/app/documentos/DiagnosticoIntegral";
import { RegistroFotograficoEditor } from "@/components/app/documentos/RegistroFotografico";
import { crearCargadorFotos } from "@/lib/registroFotograficoCarga";
import { OpcionesConOtro } from "@/components/app/OpcionesConOtro";
import { useUsuariosConRol } from "@/components/app/Responsable";
import { ESTRATEGIAS_TRATAMIENTO, RESPONSABLES, RIESGOS_CATALOGO, areasParaHallazgos, separarTratamiento, unirTratamiento, type EstrategiaTratamiento } from "@/lib/documentCatalogos";

type ClientRow = { id: string; name: string; contact_name: string | null };

const STATUS = ["draft", "review", "final", "delivered"] as const;
const STATUS_LABEL: Record<string, string> = { draft: "Borrador", review: "En revisión", final: "Final", delivered: "Entregado" };

const label = "text-xs uppercase tracking-wider text-steel";
const rgb = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;

const isMissingTable = (err: any) =>
  !!err && (err.code === "42P01" || err.code === "PGRST205" || /documents/.test(String(err.message ?? "")) && /exist|schema cache/i.test(String(err.message ?? "")));

const MigrationNotice = () => (
  <div className="border border-amber-300 bg-amber-50 p-6 flex gap-4">
    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
    <div className="text-sm text-navy space-y-2">
      <div className="font-medium">Falta crear la tabla de documentos en la base de datos.</div>
      <p className="text-steel">
        Abre Supabase → SQL Editor y ejecuta los scripts de
        <code className="mx-1 px-1 bg-white border border-border">supabase/setup/</code> (ver README de esa carpeta)
        . Después recarga esta página.
      </p>
    </div>
  </div>
);

// ═════════════════════════════════════════════════════════════════════════
// Lista de documentos
// ═════════════════════════════════════════════════════════════════════════

export const DocumentsList = () => {
  const { toast } = useToast();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState<any[]>([]);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(false);
  const [templateId, setTemplateId] = useState(DOCUMENT_TEMPLATES[0].id);
  const [clientId, setClientId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<PdfPreview | null>(null);

  const load = async () => {
    setLoading(true);
    const [d, c] = await Promise.all([
      supabase.from("documents").select("*, clients(name, contact_name)").order("updated_at", { ascending: false }),
      supabase.from("clients").select("id, name, contact_name").order("name"),
    ]);
    setMissing(isMissingTable(d.error));
    setList(d.data ?? []);
    setClients((c.data as ClientRow[]) ?? []);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const nextFolio = (t: DocumentTemplate) => {
    const prefix = `${t.folioPrefix}-${new Date().getFullYear()}-`;
    const max = list
      .map((d) => String(d.folio ?? ""))
      .filter((f) => f.startsWith(prefix))
      .map((f) => parseInt(f.slice(prefix.length), 10))
      .filter((n) => !Number.isNaN(n))
      .reduce((a, b) => Math.max(a, b), 0);
    return `${prefix}${String(max + 1).padStart(3, "0")}`;
  };

  const create = async () => {
    const t = findTemplate(templateId);
    if (!t) return;
    if (!clientId) {
      toast({ title: "Selecciona un cliente", description: "El documento se emite a nombre de un cliente registrado.", variant: "destructive" });
      return;
    }
    setCreating(true);
    const client = clients.find((c) => c.id === clientId);
    const data = emptyDocumentData(t);
    data.meta.recipient = client?.contact_name ?? "";
    const { data: row, error } = await supabase
      .from("documents")
      .insert({ folio: nextFolio(t), template: t.id, title: t.name, client_id: clientId, data: data as any, owner_id: user?.id })
      .select("id")
      .single();
    setCreating(false);
    if (error || !row) {
      console.error("[Documents.create]", error?.code ?? "error");
      if (isMissingTable(error)) setMissing(true);
      toast({ title: "No se pudo crear el documento", description: describeDbError(error, "Intenta de nuevo."), variant: "destructive" });
      return;
    }
    setOpen(false);
    navigate(`/app/documents/${row.id}`);
  };

  const viewPdf = async (d: any) => {
    const t = findTemplate(d.template);
    if (!t) return;
    setBusy(d.id);
    try {
      if (preview) URL.revokeObjectURL(preview.url);
      setPreview(
        await previewDocumentPdf({
          template: t,
          folio: d.folio,
          data: normalizeDocumentData(t, d.data),
          client: { name: d.clients?.name ?? "Cliente", contact: d.clients?.contact_name },
          cargarFoto: crearCargadorFotos(),
        }),
      );
    } catch (e: any) {
      toast({ title: "No se pudo generar el PDF", description: e?.message ?? "Intenta de nuevo.", variant: "destructive" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <PageHeader
        title="Documentos"
        description="Diagnósticos, análisis de riesgo, opiniones técnicas y demás documentos que se entregan al cliente."
        actions={
          isAdmin ? (
            <Button onClick={() => setOpen(true)} disabled={missing} className="rounded-none bg-navy hover:bg-navy-deep text-smoke text-xs uppercase tracking-wider h-10">
              <FilePlus2 className="h-4 w-4 mr-2" /> Nuevo documento
            </Button>
          ) : undefined
        }
      />

      {missing && <div className="mb-6"><MigrationNotice /></div>}

      <div className="border border-border bg-card">
        {loading ? (
          <div className="p-16 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-steel" /></div>
        ) : list.length === 0 ? (
          <div className="p-16 text-center">
            <FileStack className="h-8 w-8 text-olive mx-auto mb-3" />
            <div className="text-navy font-display text-lg">Sin documentos</div>
            <p className="text-sm text-steel mt-1">Crea el primer entregable a partir de una plantilla.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-border">
                <TableHead className={label}>Folio</TableHead>
                <TableHead className={label}>Documento</TableHead>
                <TableHead className={label}>Cliente</TableHead>
                <TableHead className={label}>Estado</TableHead>
                <TableHead className={label}>Actualizado</TableHead>
                <TableHead className={`${label} text-right`}>{isAdmin ? "Acciones" : "PDF"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((d) => (
                <TableRow key={d.id} className="border-border cursor-pointer" onClick={() => navigate(`/app/documents/${d.id}`)}>
                  <TableCell className="font-medium text-navy">{d.folio}</TableCell>
                  <TableCell className="text-navy">{d.data?.meta?.title || findTemplate(d.template)?.name || d.title}</TableCell>
                  <TableCell className="text-steel text-sm">{d.clients?.name ?? "—"}</TableCell>
                  <TableCell className="text-steel text-sm">{STATUS_LABEL[d.status] ?? d.status}</TableCell>
                  <TableCell className="text-steel text-sm">{new Date(d.updated_at).toLocaleDateString("es")}</TableCell>
                  <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    {isAdmin && (
                      <Button size="sm" variant="ghost" className="rounded-none h-8 text-navy" onClick={() => navigate(`/app/documents/${d.id}`)} aria-label={`Editar ${d.folio}`} title="Editar (solo administradores)">
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" className="rounded-none h-8 text-navy" onClick={() => viewPdf(d)} disabled={busy === d.id} aria-label={`Ver PDF de ${d.folio}`}>
                      {busy === d.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl rounded-none max-h-[90dvh] flex flex-col">
          <DialogHeader><DialogTitle className="font-display text-navy">Nuevo documento</DialogTitle></DialogHeader>
          {/* La lista de plantillas se desplaza; cliente y botón quedan siempre a la vista */}
          <div className="flex flex-col gap-5 min-h-0">
            <div className="grid sm:grid-cols-2 gap-2 overflow-y-auto min-h-0 pr-1">
              {DOCUMENT_TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTemplateId(t.id)}
                  className={`text-left border p-4 transition-colors ${templateId === t.id ? "border-navy bg-secondary" : "border-border hover:bg-secondary/50"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-navy">{t.name}</span>
                    <span className="font-mono text-[11px] text-olive">{t.serviceCode}</span>
                  </div>
                  <p className="text-xs text-steel mt-1 leading-relaxed">{t.description}</p>
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <Label className={label}>Cliente</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger className="rounded-none"><SelectValue placeholder="Selecciona un cliente" /></SelectTrigger>
                <SelectContent>
                  {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              {clients.length === 0 && (
                <p className="text-xs text-steel">No hay clientes registrados. Créalo en <Link to="/app/clients" className="underline">Clientes</Link> o desde una cotización.</p>
              )}
            </div>
            <Button onClick={create} disabled={creating} className="w-full rounded-none bg-navy hover:bg-navy-deep text-smoke uppercase tracking-wider text-xs h-12">
              {creating ? "Creando…" : "Crear y empezar a llenar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <PdfPreviewDialog preview={preview} onClose={() => { if (preview) URL.revokeObjectURL(preview.url); setPreview(null); }} />
    </div>
  );
};

// ═════════════════════════════════════════════════════════════════════════
// Editor de un documento
// ═════════════════════════════════════════════════════════════════════════

type SaveState = "idle" | "saving" | "saved" | "error";

export const DocumentEditor = () => {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  // Solo los administradores editan; los demás perfiles ven el documento y su PDF
  const { isAdmin } = useAuth();
  const [row, setRow] = useState<any | null>(null);
  const [missing, setMissing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [data, setData] = useState<DocumentData | null>(null);
  const [clientId, setClientId] = useState("");
  const [status, setStatus] = useState("draft");
  const [save, setSave] = useState<SaveState>("idle");
  const [preview, setPreview] = useState<PdfPreview | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const dirty = useRef(false);
  const backupKey = `stratec.doc.${id}`;

  const template = useMemo(() => (row ? findTemplate(row.template) : undefined), [row]);

  useEffect(() => {
    (async () => {
      const [d, c] = await Promise.all([
        supabase.from("documents").select("*").eq("id", id!).maybeSingle(),
        supabase.from("clients").select("id, name, contact_name").order("name"),
      ]);
      setClients((c.data as ClientRow[]) ?? []);
      if (d.error) {
        setMissing(isMissingTable(d.error));
        setNotFound(!isMissingTable(d.error));
        return;
      }
      if (!d.data) { setNotFound(true); return; }
      const t = findTemplate(d.data.template);
      if (!t) { setNotFound(true); return; }
      // Si hay un respaldo local más reciente (p. ej. falló el guardado), se usa ese
      let initial = normalizeDocumentData(t, d.data.data);
      try {
        const bk = JSON.parse(localStorage.getItem(`stratec.doc.${id}`) ?? "null");
        if (bk?.savedAt && new Date(bk.savedAt) > new Date(d.data.updated_at)) initial = normalizeDocumentData(t, bk.data);
      } catch { /* respaldo inválido: se ignora */ }
      setRow(d.data);
      setData(initial);
      setClientId(d.data.client_id ?? "");
      setStatus(d.data.status);
    })();
  }, [id]);

  // Guardado automático (1.2 s después del último cambio) + respaldo local inmediato
  useEffect(() => {
    if (!data || !row || !dirty.current || !isAdmin) return;
    try { localStorage.setItem(backupKey, JSON.stringify({ savedAt: new Date().toISOString(), data })); } catch { /* sin espacio */ }
    setSave("saving");
    const h = setTimeout(async () => {
      const { error } = await supabase
        .from("documents")
        .update({ data: data as any, client_id: clientId || null, status, title: data.meta.title?.trim() || template?.name || row.title })
        .eq("id", row.id);
      if (error) {
        console.error("[Documents.save]", error.code ?? "error");
        setSave("error");
      } else {
        setSave("saved");
        localStorage.removeItem(backupKey);
      }
    }, 1200);
    return () => clearTimeout(h);
  }, [data, clientId, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = useCallback((fn: (d: DocumentData) => DocumentData) => {
    dirty.current = true;
    setData((d) => (d ? fn(d) : d));
  }, []);
  const setMeta = (k: keyof DocumentData["meta"], v: string) => patch((d) => ({ ...d, meta: { ...d.meta, [k]: v } }));
  // Inmuebles capturados en el módulo Inmuebles y plano (por ahora viven en este navegador).
  const inmuebles = useMemo(() => cargarInmuebles().inmuebles, []);
  const usuarios = useUsuariosConRol(isAdmin);
  const consultores = useMemo(() => usuarios.map((u) => u.nombre).filter(Boolean), [usuarios]);
  const areas = useMemo(() => areasParaHallazgos(inmuebles.find((i) => i.id === data?.meta.inmuebleId)), [inmuebles, data?.meta.inmuebleId]);
  const traerDelPlano = () => {
    const inm = inmuebles.find((i) => i.id === data?.meta.inmuebleId);
    if (!inm || !template) return;
    const tieneDescripcion = template.blocks.some((b) => b.type === "text" && b.key === "descripcion");
    const tieneHallazgos = template.blocks.some((b) => b.type === "findings");
    patch((d) => ({
      ...d,
      meta: { ...d.meta, location: d.meta.location?.trim() ? d.meta.location : ubicacionDesdePlano(inm) },
      sections: tieneDescripcion ? { ...d.sections, descripcion: descripcionDesdePlano(inm, template.id) } : d.sections,
      findings: tieneHallazgos ? fusionarHallazgos(d.findings, hallazgosDesdePlano(inm, template.id)) : d.findings,
    }));
    toast({ title: "Datos traídos del plano", description: "Descripción del inmueble y hallazgos actualizados. El plano va como anexo en el PDF." });
  };
  const setSection = (k: string, v: string) => patch((d) => ({ ...d, sections: { ...d.sections, [k]: v } }));

  function listOps<K extends "findings" | "risks" | "actions">(key: K, make: () => DocumentData[K][number]) {
    type T = DocumentData[K][number];
    return {
      add: () => patch((d) => ({ ...d, [key]: [...(d[key] as T[]), make()] })),
      remove: (i: number) => patch((d) => ({ ...d, [key]: (d[key] as T[]).filter((_, idx) => idx !== i) })),
      update: (i: number, p: Partial<T>) => patch((d) => ({ ...d, [key]: (d[key] as T[]).map((x, idx) => (idx === i ? { ...x, ...p } : x)) })),
    };
  }
  const findingsOps = listOps("findings", newFinding);
  const risksOps = listOps("risks", newRisk);
  const actionsOps = listOps("actions", newAction);

  const viewPdf = async () => {
    if (!data || !template || !row) return;
    setPdfBusy(true);
    try {
      const c = clients.find((x) => x.id === clientId);
      if (preview) URL.revokeObjectURL(preview.url);
      const inm = data.meta.inmuebleId ? inmuebles.find((i) => i.id === data.meta.inmuebleId) : undefined;
      setPreview(
        await previewDocumentPdf({
          template,
          folio: row.folio,
          data,
          client: { name: c?.name ?? "Cliente", contact: c?.contact_name },
          anexos: inm
            ? (doc, folio) => agregarAnexoPlano(doc, { inm, tipo: tipoPlanoPara(template.id), elaboro: data.meta.consultant || undefined }, folio)
            : undefined,
          cargarFoto: crearCargadorFotos(),
        }),
      );
    } catch (e: any) {
      toast({ title: "No se pudo generar el PDF", description: e?.message ?? "Intenta de nuevo.", variant: "destructive" });
    } finally {
      setPdfBusy(false);
    }
  };

  if (missing) return <div><BackLink /><MigrationNotice /></div>;
  if (notFound) return <div><BackLink /><p className="text-steel">No se encontró el documento.</p></div>;
  if (!data || !template || !row) return <div className="p-16 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-steel" /></div>;

  // Bloques que se muestran (el Diagnóstico Integral oculta los de módulos no elegidos)
  const visibles = template.blocks.filter((b) => bloqueVisible(b, data));
  const numerados = numeraEnTitulo(template) ? numerarApartados(visibles) : null;

  return (
    <div className="pb-24">
      <BackLink />
      <PageHeader
        eyebrow={`${template.name} · ${row.folio}`}
        title={data.meta.title?.trim() || template.name}
        description={clients.find((c) => c.id === clientId)?.name ?? "Sin cliente"}
        actions={
          <div className="flex items-center gap-3">
            {isAdmin ? <SaveIndicator state={save} /> : <span className="text-[11px] uppercase tracking-wider text-steel">Solo lectura</span>}
            <Select value={status} disabled={!isAdmin} onValueChange={(v) => { dirty.current = true; setStatus(v); }}>
              <SelectTrigger className="rounded-none h-10 w-36 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>{STATUS.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>)}</SelectContent>
            </Select>
            <Button onClick={viewPdf} disabled={pdfBusy} className="rounded-none bg-navy hover:bg-navy-deep text-smoke text-xs uppercase tracking-wider h-10">
              {pdfBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Eye className="h-4 w-4 mr-2" />} Vista previa PDF
            </Button>
          </div>
        }
      />

      <fieldset disabled={!isAdmin} className="space-y-6 max-w-5xl min-w-0">
        {/* Datos generales */}
        <Card title="Datos generales" hint="Aparecen en la portada y en la ficha del documento.">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Título en portada (opcional)">
              <Input className="rounded-none" value={data.meta.title ?? ""} placeholder={template.name} onChange={(e) => setMeta("title", e.target.value)} />
            </Field>
            <Field label="Cliente">
              <Select value={clientId} onValueChange={(v) => { dirty.current = true; setClientId(v); }}>
                <SelectTrigger className="rounded-none"><SelectValue placeholder="Selecciona un cliente" /></SelectTrigger>
                <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Atención (quien recibe)">
              <Input className="rounded-none" value={data.meta.recipient ?? ""} onChange={(e) => setMeta("recipient", e.target.value)} />
            </Field>
            <Field label="Elaboró (consultor)">
              <OpcionesConOtro valor={data.meta.consultant ?? ""} opciones={consultores} placeholder="Elegir consultor" etiqueta="Elaboró (consultor)" onCambio={(v) => setMeta("consultant", v)} />
            </Field>
            <Field label="Inmueble del plano (anexo)">
              <div className="flex gap-2">
                <Select value={data.meta.inmuebleId ?? "ninguno"} onValueChange={(v) => setMeta("inmuebleId", v === "ninguno" ? "" : v)}>
                  <SelectTrigger className="rounded-none"><SelectValue placeholder="Sin plano" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ninguno">Sin plano</SelectItem>
                    {inmuebles.map((i) => <SelectItem key={i.id} value={i.id}>{i.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button type="button" variant="outline" onClick={traerDelPlano} disabled={!data.meta.inmuebleId || !inmuebles.some((i) => i.id === data.meta.inmuebleId)} className="rounded-none shrink-0 text-xs">
                  <MapPinned className="h-4 w-4 mr-1.5" /> Traer del plano
                </Button>
              </div>
              {data.meta.inmuebleId && !inmuebles.some((i) => i.id === data.meta.inmuebleId) && (
                <p className="mt-1 text-[11px] text-steel">Ese plano se capturó en otro equipo o navegador; mientras no exista la base de datos solo se ve donde se capturó.</p>
              )}
            </Field>
            <Field label="Ubicación del inmueble">
              <Input className="rounded-none" value={data.meta.location ?? ""} placeholder="Calle, colonia, municipio, estado" onChange={(e) => setMeta("location", e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Fecha de inspección">
                <Input type="date" className="rounded-none" value={data.meta.visitDate ?? ""} onChange={(e) => setMeta("visitDate", e.target.value)} />
              </Field>
              <Field label="Fecha de emisión">
                <Input type="date" className="rounded-none" value={data.meta.issueDate ?? ""} onChange={(e) => setMeta("issueDate", e.target.value)} />
              </Field>
            </div>
          </div>
        </Card>

        {data.pipc && <PipcDatos template={template} data={data} patch={patch} />}

        {visibles.map((b, i) => {
          if (b.type === "apartado" || b.type === "plano") return <PipcBloque key={b.key} block={b} data={data} patch={patch} />;
          // El Diagnóstico Integral numera en el título y renumera sin huecos al ocultar módulos.
          const num = numerados?.[i];
          const n = num ? (num.numero !== null ? String(num.numero).padStart(2, "0") : undefined) : ("code" in b && b.code) || String(i + 1).padStart(2, "0");
          const titulo = num ? num.titulo : "title" in b ? b.title : "";
          if (b.type === "ficha_integral")
            return (
              <Card key="ficha_integral" title={b.title} hint={b.hint}>
                {isAdmin && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-secondary/30 px-3 py-2">
                    <p className="text-xs text-steel">Si el diagnóstico se levantó en el panel (paso 3 del proyecto), trae aquí su ficha, PESTEL, hallazgos, riesgos, plan de mejora y registro fotográfico.</p>
                    <TraerDelDiagnostico
                      data={data}
                      onAplicar={(nuevo, aviso) => { patch(() => nuevo); toast({ title: "Datos traídos del diagnóstico", description: aviso }); }}
                    />
                  </div>
                )}
                <FichaIntegralEditor data={data} patch={patch} />
              </Card>
            );
          if (b.type === "photos")
            return (
              <Card key="photos" n={n} title={titulo} hint={b.hint}>
                <RegistroFotograficoEditor data={data} patch={patch} />
              </Card>
            );
          if (b.type === "pestel")
            return (
              <Card key="pestel" n={n} title={titulo} hint={b.hint}>
                <PestelEditor data={data} patch={patch} />
              </Card>
            );
          if (b.type === "findings" && b.integral)
            return (
              <Card key="findings" n={n} title={titulo} hint={b.hint} onAdd={findingsOps.add} addLabel="Agregar hallazgo">
                {data.findings.length === 0 && <p className="text-xs text-steel">Sin hallazgos. Agrégalos aquí o usa «Traer del diagnóstico» en la ficha técnica.</p>}
                {data.findings.map((f, k) => (
                  <HallazgoIntegral
                    key={f.id}
                    f={f}
                    index={k}
                    onChange={(p) => findingsOps.update(k, p)}
                    onRemove={() => findingsOps.remove(k)}
                    areaCampo={<OpcionesConOtro valor={f.area} opciones={areas} placeholder="Área o proceso" etiqueta="Área o proceso" onCambio={(v) => findingsOps.update(k, { area: v })} />}
                  />
                ))}
              </Card>
            );
          if (b.type === "text")
            return (
              <Card key={b.key} n={n} title={titulo} hint={b.hint}>
                <Textarea
                  className="rounded-none min-h-[160px] text-sm leading-relaxed"
                  value={data.sections[b.key] ?? ""}
                  onChange={(e) => setSection(b.key, e.target.value)}
                  placeholder="Escribe aquí. Deja una línea en blanco entre párrafos; inicia con «- » para viñetas."
                />
              </Card>
            );
          if (b.type === "findings")
            return (
              <Card key="findings" n={n} title={titulo} hint={b.hint} onAdd={findingsOps.add} addLabel="Agregar hallazgo">
                {data.findings.map((f, k) => (
                  <RowBox key={f.id} index={k} onRemove={() => findingsOps.remove(k)}>
                    <div className="grid sm:grid-cols-12 gap-2">
                      <OpcionesConOtro className="sm:col-span-4" valor={f.area} opciones={areas} placeholder="Elegir área" etiqueta="Área" onCambio={(v) => findingsOps.update(k, { area: v })} />
                      <div className="sm:col-span-3">
                        <Select value={f.severity} onValueChange={(v) => findingsOps.update(k, { severity: v as Severity })}>
                          <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
                          <SelectContent>{(Object.keys(SEVERITY_LABEL) as Severity[]).map((s) => <SelectItem key={s} value={s}>Riesgo {SEVERITY_LABEL[s].toLowerCase()}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <Textarea className="rounded-none sm:col-span-12 text-sm" rows={2} placeholder="Descripción del hallazgo" value={f.description} onChange={(e) => findingsOps.update(k, { description: e.target.value })} />
                    </div>
                  </RowBox>
                ))}
              </Card>
            );
          if (b.type === "risks")
            return (
              <Card key="risks" n={n} title={titulo} hint={b.hint} onAdd={risksOps.add} addLabel="Agregar riesgo">
                {data.risks.map((r, k) => (
                  <RiskRow key={r.id} risk={r} index={k} onChange={(p) => risksOps.update(k, p)} onRemove={() => risksOps.remove(k)}>
                    {b.integral && <RiesgoIntegralCampos r={r} onChange={(p) => risksOps.update(k, p)} />}
                  </RiskRow>
                ))}
              </Card>
            );
          if (b.type === "heatmap")
            return (
              <Card key="heatmap" n={n} title={titulo} hint="Se genera solo a partir de la matriz de riesgos.">
                <HeatmapPreview risks={data.risks} />
              </Card>
            );
          if (b.type === "actions")
            return (
              <Card key="actions" n={n} title={titulo} hint={b.hint} onAdd={actionsOps.add} addLabel="Agregar acción">
                {data.actions.map((a, k) => (
                  <RowBox key={a.id} index={k} onRemove={() => actionsOps.remove(k)}>
                    <div className="grid sm:grid-cols-12 gap-2">
                      <Textarea className="rounded-none sm:col-span-12 text-sm" rows={2} placeholder="Acción recomendada" value={a.action} onChange={(e) => actionsOps.update(k, { action: e.target.value })} />
                      <div className="sm:col-span-3">
                        <Select value={a.priority} onValueChange={(v) => actionsOps.update(k, { priority: v as Priority })}>
                          <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
                          <SelectContent>{(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => <SelectItem key={p} value={p}>Prioridad {PRIORITY_LABEL[p].toLowerCase()}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-4">
                        <Select value={a.term} onValueChange={(v) => actionsOps.update(k, { term: v as Term })}>
                          <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
                          <SelectContent>{(Object.keys(TERM_LABEL) as Term[]).map((t) => <SelectItem key={t} value={t}>{TERM_LABEL[t]}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <OpcionesConOtro className="sm:col-span-5" valor={a.responsible} opciones={RESPONSABLES} placeholder="Elegir responsable" etiqueta="Responsable" onCambio={(v) => actionsOps.update(k, { responsible: v })} />
                    </div>
                    {b.integral && <AccionIntegralCampos a={a} onChange={(p) => actionsOps.update(k, p)} />}
                  </RowBox>
                ))}
              </Card>
            );
          if (b.type === "verdict")
            return (
              <Card key="verdict" n={n} title={titulo} hint={b.hint}>
                <div className="grid sm:grid-cols-3 gap-2">
                  {(Object.keys(VERDICT_LABEL) as Verdict[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => patch((d) => ({ ...d, verdict: v }))}
                      className={`border p-4 text-sm text-left transition-colors ${data.verdict === v ? "border-navy bg-secondary text-navy font-medium" : "border-border text-steel hover:bg-secondary/50"}`}
                    >
                      <span className="inline-block h-2.5 w-2.5 mr-2 align-middle" style={{ background: rgb(LEVEL_RGB[v === "favorable" ? "bajo" : v === "condicionado" ? "medio" : "critico"]) }} />
                      {VERDICT_LABEL[v]}
                    </button>
                  ))}
                </div>
              </Card>
            );
          return null;
        })}
      </fieldset>

      <PdfPreviewDialog preview={preview} onClose={() => { if (preview) URL.revokeObjectURL(preview.url); setPreview(null); }} />
    </div>
  );
};

// ─── Piezas de UI ───────────────────────────────────────────────────────────

const BackLink = () => (
  <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
    <Link to="/app/documents" className="inline-flex items-center gap-2 text-xs uppercase tracking-wider text-steel hover:text-navy">
      <ArrowLeft className="h-3.5 w-3.5" /> Documentos
    </Link>
    <VolverAlProyecto />
  </div>
);

const SaveIndicator = ({ state }: { state: SaveState }) => (
  <span className="text-xs text-steel min-w-[92px] text-right">
    {state === "saving" && <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" />Guardando…</span>}
    {state === "saved" && <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-olive" />Guardado</span>}
    {state === "error" && <span className="inline-flex items-center gap-1 text-red-700"><AlertTriangle className="h-3 w-3" />Sin guardar</span>}
  </span>
);

const Field = ({ label: l, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-2">
    <Label className={label}>{l}</Label>
    {children}
  </div>
);

const Card = ({ n, title, hint, children, onAdd, addLabel }: { n?: string; title: string; hint?: string; children: React.ReactNode; onAdd?: () => void; addLabel?: string }) => (
  <section className="border border-border bg-card">
    <header className="px-5 py-4 border-b border-border flex items-start justify-between gap-4">
      <div>
        <div className="flex items-baseline gap-3">
          {n && <span className="font-display text-olive text-lg">{n}</span>}
          <h2 className="font-display text-navy text-lg">{title}</h2>
        </div>
        {hint && <p className="text-xs text-steel mt-1">{hint}</p>}
      </div>
      {onAdd && (
        <Button type="button" size="sm" variant="ghost" onClick={onAdd} className="rounded-none text-xs h-8 shrink-0">
          <Plus className="h-3 w-3 mr-1" />{addLabel}
        </Button>
      )}
    </header>
    <div className="p-5 space-y-3">{children}</div>
  </section>
);

const RowBox = ({ index, onRemove, children }: { index: number; onRemove: () => void; children: React.ReactNode }) => (
  <div className="border border-border bg-secondary/20 p-3 flex gap-3">
    <span className="font-mono text-xs text-olive pt-2.5 w-6 shrink-0">{String(index + 1).padStart(2, "0")}</span>
    <div className="flex-1 min-w-0">{children}</div>
    <Button type="button" size="icon" variant="ghost" className="h-9 w-9 shrink-0" onClick={onRemove} aria-label="Quitar">
      <Trash2 className="h-4 w-4 text-steel" />
    </Button>
  </div>
);

const LevelBadge = ({ score }: { score: number }) => {
  const lvl = riskLevel(score);
  return (
    <span className="inline-flex items-center justify-center px-2 h-9 text-[11px] uppercase tracking-wider text-white font-medium w-full" style={{ background: rgb(LEVEL_RGB[lvl]) }}>
      {RISK_LEVEL_LABEL[lvl]} · {score}
    </span>
  );
};

const RiskRow = ({ risk: r, index, onChange, onRemove, children }: { risk: Risk; index: number; onChange: (p: Partial<Risk>) => void; onRemove: () => void; children?: React.ReactNode }) => (
  <RowBox index={index} onRemove={onRemove}>
    <div className="grid sm:grid-cols-12 gap-2">
      <OpcionesConOtro className="sm:col-span-12" valor={r.name} grupos={RIESGOS_CATALOGO} placeholder={`R-${String(index + 1).padStart(2, "0")} · Elegir riesgo`} etiqueta="Riesgo" onCambio={(v) => onChange({ name: v })} />
      <Input className="rounded-none sm:col-span-6" placeholder="Causa / amenaza" value={r.cause} onChange={(e) => onChange({ cause: e.target.value })} />
      <Input className="rounded-none sm:col-span-6" placeholder="Consecuencia" value={r.consequence} onChange={(e) => onChange({ consequence: e.target.value })} />
      <div className="sm:col-span-4">
        <Select value={String(r.probability)} onValueChange={(v) => onChange({ probability: Number(v) })}>
          <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
          <SelectContent>{!r.probability && <SelectItem value="0"><span className="text-steel">Probabilidad sin valorar</span></SelectItem>}{[1, 2, 3, 4, 5].map((p) => <SelectItem key={p} value={String(p)}>Probabilidad {p} · {PROBABILITY_LABEL[p]}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="sm:col-span-4">
        <Select value={String(r.impact)} onValueChange={(v) => onChange({ impact: Number(v) })}>
          <SelectTrigger className="rounded-none"><SelectValue /></SelectTrigger>
          <SelectContent>{!r.impact && <SelectItem value="0"><span className="text-steel">Impacto sin valorar</span></SelectItem>}{[1, 2, 3, 4, 5].map((p) => <SelectItem key={p} value={String(p)}>Impacto {p} · {IMPACT_LABEL[p]}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="sm:col-span-4">{riskScore(r) > 0 ? <LevelBadge score={riskScore(r)} /> : <span className="inline-flex items-center justify-center px-2 h-9 text-[11px] text-steel border border-dashed border-border w-full">Sin valorar</span>}</div>
      <Input className="rounded-none sm:col-span-6" placeholder="Controles existentes" value={r.controls} onChange={(e) => onChange({ controls: e.target.value })} />
      <Tratamiento valor={r.treatment} onCambio={(v) => onChange({ treatment: v })} />
    </div>
    {children}
  </RowBox>
);

/** Tratamiento: estrategia de ISO 31000 (lista) y la medida concreta (texto). */
const Tratamiento = ({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) => {
  const { estrategia, detalle } = separarTratamiento(valor);
  return (
    <div className="sm:col-span-6 grid grid-cols-5 gap-2">
      <div className="col-span-2">
        <Select value={estrategia ?? "__sin__"} onValueChange={(v) => onCambio(unirTratamiento(v === "__sin__" ? undefined : (v as EstrategiaTratamiento), detalle))}>
          <SelectTrigger className="rounded-none" aria-label="Estrategia de tratamiento"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__sin__"><span className="text-steel">Tratamiento</span></SelectItem>
            {ESTRATEGIAS_TRATAMIENTO.map((e) => <SelectItem key={e} value={e}>{e}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Input className="rounded-none col-span-3" placeholder="Medida (p. ej. botón de pánico)" value={detalle} onChange={(e) => onCambio(unirTratamiento(estrategia, e.target.value))} />
    </div>
  );
};

const HeatmapPreview = ({ risks }: { risks: Risk[] }) => (
  <div className="flex gap-6 flex-wrap items-start">
    <div>
      <div className="text-[10px] uppercase tracking-wider text-steel mb-1">Probabilidad ↑ · Impacto →</div>
      <div className="grid grid-cols-5 gap-0.5 w-[260px]">
        {[5, 4, 3, 2, 1].flatMap((p) =>
          [1, 2, 3, 4, 5].map((im) => {
            const ids = risks.map((r, i) => ({ r, i })).filter(({ r }) => r.probability === p && r.impact === im).map(({ i }) => `R-${String(i + 1).padStart(2, "0")}`);
            const c = LEVEL_RGB[riskLevel(p * im)];
            return (
              <div key={`${p}-${im}`} className="aspect-square flex items-center justify-center text-[9px] text-white font-medium text-center leading-tight" style={{ background: rgb(c), opacity: ids.length ? 1 : 0.3 }} title={`P${p} × I${im}`}>
                {ids.slice(0, 2).join(" ")}{ids.length > 2 ? ` +${ids.length - 2}` : ""}
              </div>
            );
          }),
        )}
      </div>
    </div>
    <div className="text-sm text-steel space-y-1 pt-5">
      {(["critico", "alto", "medio", "bajo"] as const).map((l) => (
        <div key={l} className="flex items-center gap-2">
          <span className="h-3 w-3 inline-block" style={{ background: rgb(LEVEL_RGB[l]) }} />
          {RISK_LEVEL_LABEL[l]}: <b className="text-navy">{risks.filter((r) => riskScore(r) > 0 && riskLevel(riskScore(r)) === l).length}</b>
        </div>
      ))}
    </div>
  </div>
);
