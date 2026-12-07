// Piezas del editor de Documentos para la plantilla "Diagnóstico Integral de
// Seguridad": ficha técnica con giro y módulos, contexto PESTEL, ficha ampliada
// de hallazgos, riesgo residual, plan de mejora y "Traer del diagnóstico".
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Download, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SelectorDiagnostico } from "@/components/app/mdesr/SelectorDiagnostico";
import {
  AVISO_OBSERVACION, AVISO_PESTEL, CIRCULACION, DIMENSIONES_PESTEL, GIROS, INCERTIDUMBRES, MENSAJE_FALTA_10,
  MODULOS_INTEGRALES, MODULOS_ORIGEN, TIPOS_DATO, cargarExpediente, clienteMdesr, errorMdesr, listarDiagnosticos,
  listarProyectos,
  type DiagnosticoResumen, type ModuloIntegral, type ProyectoVisible,
} from "@/lib/mdesr";
import {
  IMPACT_LABEL, PROBABILITY_LABEL, RISK_LEVEL_LABEL, LEVEL_RGB, SEVERITY_LABEL, integralInicial, newPestelRow, riskLevel,
  type Action, type DocumentData, type Finding, type IntegralData, type PestelRow, type Risk, type RiskLevel,
} from "@/lib/documentTemplates";
import { accionEsObservacion } from "@/lib/documentPdf";
import { documentoConRegistroFotografico, tieneListas } from "@/lib/diagnosticoIntegralDoc";

type Patch = (fn: (d: DocumentData) => DocumentData) => void;

const label = "text-xs uppercase tracking-wider text-steel";
const rgb = (c: [number, number, number]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const SIN = "__sin__";

const Campo = ({ etiqueta, children, className }: { etiqueta: string; children: React.ReactNode; className?: string }) => (
  <div className={`space-y-2 ${className ?? ""}`}>
    <Label className={label}>{etiqueta}</Label>
    {children}
  </div>
);

const integralDe = (d: DocumentData): IntegralData => d.integral ?? integralInicial();
const conIntegral = (d: DocumentData, fn: (i: IntegralData) => IntegralData): DocumentData => ({ ...d, integral: fn(integralDe(d)) });

// ═════════════════════════════════════════════════════════════════════════
// Ficha técnica: giro, módulos, periodo, responsable, versión, circulación y alcance
// ═════════════════════════════════════════════════════════════════════════

export function FichaIntegralEditor({ data, patch }: { data: DocumentData; patch: Patch }) {
  const it = integralDe(data);
  const f = it.ficha;
  const setFicha = (k: keyof IntegralData["ficha"], v: string) =>
    patch((d) => conIntegral(d, (i) => ({ ...i, ficha: { ...i.ficha, [k]: v || undefined } })));
  const setGiro = (v: string) =>
    patch((d) => conIntegral(d, (i) => {
      const giro = (v === SIN ? "" : v) as IntegralData["giro"];
      // Al elegir el giro se marcan sus módulos sugeridos (sin quitar los que ya estaban).
      const sugeridos = giro ? GIROS.find((g) => g.id === giro)?.modulosSugeridos ?? [] : [];
      return { ...i, giro, modulos: [...new Set([...i.modulos, ...sugeridos])] };
    }));
  const toggleModulo = (m: ModuloIntegral, on: boolean) =>
    patch((d) => conIntegral(d, (i) => ({ ...i, modulos: on ? [...new Set([...i.modulos, m])] : i.modulos.filter((x) => x !== m) })));

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 gap-4">
        <Campo etiqueta="Giro o contexto">
          <Select value={it.giro || SIN} onValueChange={setGiro}>
            <SelectTrigger className="rounded-none" aria-label="Giro o contexto"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={SIN}><span className="text-steel">Sin elegir</span></SelectItem>
              {GIROS.map((g) => <SelectItem key={g.id} value={g.id}>{g.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-steel">El giro agrega preguntas y amenazas típicas, y marca los módulos sugeridos.</p>
        </Campo>
        <Campo etiqueta="Nivel de circulación">
          <Select value={f.circulation ?? SIN} onValueChange={(v) => setFicha("circulation", v === SIN ? "" : v)}>
            <SelectTrigger className="rounded-none" aria-label="Nivel de circulación"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={SIN}><span className="text-steel">Sin indicar</span></SelectItem>
              {CIRCULACION.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Campo>
      </div>

      <div className="space-y-2">
        <Label className={label}>Módulos técnicos</Label>
        <p className="text-[11px] text-steel">El tronco común (contexto, amenazas, hallazgos, valoración y plan de mejora) va siempre. Cada módulo agrega su apartado al documento.</p>
        <div className="grid sm:grid-cols-2 gap-2">
          {MODULOS_INTEGRALES.map((m) => {
            const on = it.modulos.includes(m.id);
            return (
              <label key={m.id} className={`flex gap-3 border p-3 cursor-pointer ${on ? "border-navy bg-secondary" : "border-border"}`}>
                <Checkbox checked={on} onCheckedChange={(v) => toggleModulo(m.id, v === true)} aria-label={m.label} className="mt-0.5" />
                <span className="text-sm">
                  <span className="text-navy font-medium">{m.label}</span>
                  <span className="block text-xs text-steel mt-0.5">{m.descripcion}</span>
                  {on && m.aviso && <span className="block text-[11px] text-amber-800 mt-1">{m.aviso}</span>}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="grid sm:grid-cols-4 gap-4">
        <Campo etiqueta="Periodo evaluado: desde">
          <Input type="date" className="rounded-none" value={f.periodFrom ?? ""} onChange={(e) => setFicha("periodFrom", e.target.value)} />
        </Campo>
        <Campo etiqueta="Hasta">
          <Input type="date" className="rounded-none" value={f.periodTo ?? ""} onChange={(e) => setFicha("periodTo", e.target.value)} />
        </Campo>
        <Campo etiqueta="Responsable">
          <Input className="rounded-none" value={f.responsible ?? ""} placeholder="Puesto o área" onChange={(e) => setFicha("responsible", e.target.value)} />
        </Campo>
        <Campo etiqueta="Versión">
          <Input className="rounded-none" value={f.version ?? ""} placeholder="p. ej. 1.0" onChange={(e) => setFicha("version", e.target.value)} />
        </Campo>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Campo etiqueta="Qué se revisó">
          <Textarea className="rounded-none text-sm" rows={3} value={f.scopeIncluded ?? ""} placeholder="Áreas, procesos y horarios incluidos" onChange={(e) => setFicha("scopeIncluded", e.target.value)} />
        </Campo>
        <Campo etiqueta="Qué quedó fuera">
          <Textarea className="rounded-none text-sm" rows={3} value={f.scopeExcluded ?? ""} placeholder="Lo que no se revisó y por qué" onChange={(e) => setFicha("scopeExcluded", e.target.value)} />
        </Campo>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Contexto PESTEL: tabla por dimensión
// ═════════════════════════════════════════════════════════════════════════

export function PestelEditor({ data, patch }: { data: DocumentData; patch: Patch }) {
  const filas = integralDe(data).pestel;
  const agregar = (dim: PestelRow["dimension"]) => patch((d) => conIntegral(d, (i) => ({ ...i, pestel: [...i.pestel, newPestelRow(dim)] })));
  const quitar = (id: string) => patch((d) => conIntegral(d, (i) => ({ ...i, pestel: i.pestel.filter((r) => r.id !== id) })));
  const cambiar = (id: string, p: Partial<PestelRow>) =>
    patch((d) => conIntegral(d, (i) => ({ ...i, pestel: i.pestel.map((r) => (r.id === id ? { ...r, ...p } : r)) })));

  return (
    <div className="space-y-4">
      <p className="text-xs text-amber-800 border border-amber-300 bg-amber-50 px-3 py-2">{AVISO_PESTEL} No anotes cifras sin su fuente.</p>
      {DIMENSIONES_PESTEL.map((dim) => {
        const propias = filas.filter((r) => r.dimension === dim.id);
        return (
          <div key={dim.id} className="border border-border">
            <div className="flex items-start justify-between gap-3 px-3 py-2 bg-secondary/40 border-b border-border">
              <div>
                <span className="font-display text-olive mr-2">{dim.letra}</span>
                <span className="text-navy font-medium text-sm">{dim.label}</span>
                <p className="text-[11px] text-steel mt-0.5">{dim.ayuda}</p>
              </div>
              <Button type="button" size="sm" variant="ghost" className="rounded-none text-xs h-8 shrink-0" onClick={() => agregar(dim.id)}>
                <Plus className="h-3 w-3 mr-1" />Agregar factor
              </Button>
            </div>
            <div className="p-3 space-y-2">
              {propias.length === 0 && <p className="text-xs text-steel">Sin factores en esta dimensión.</p>}
              {propias.map((r) => (
                <div key={r.id} className="grid sm:grid-cols-12 gap-2 border border-border bg-secondary/20 p-2">
                  <Input className="rounded-none sm:col-span-4" aria-label="Factor" placeholder="Factor" value={r.factor} onChange={(e) => cambiar(r.id, { factor: e.target.value })} />
                  <Input className="rounded-none sm:col-span-4" aria-label="Evidencia o fuente" placeholder="Evidencia o fuente" value={r.evidence} onChange={(e) => cambiar(r.id, { evidence: e.target.value })} />
                  <div className="sm:col-span-3">
                    <Select value={r.uncertainty || SIN} onValueChange={(v) => cambiar(r.id, { uncertainty: (v === SIN ? "" : v) as PestelRow["uncertainty"] })}>
                      <SelectTrigger className="rounded-none" aria-label="Incertidumbre"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SIN}><span className="text-steel">Incertidumbre</span></SelectItem>
                        {INCERTIDUMBRES.map((u) => <SelectItem key={u.id} value={u.id}>Incertidumbre {u.label.toLowerCase()}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="button" size="icon" variant="ghost" className="h-9 w-9 sm:col-span-1 justify-self-end" onClick={() => quitar(r.id)} aria-label="Quitar factor">
                    <Trash2 className="h-4 w-4 text-steel" />
                  </Button>
                  <Input className="rounded-none sm:col-span-6" aria-label="Efecto posible" placeholder="Efecto posible" value={r.effect} onChange={(e) => cambiar(r.id, { effect: e.target.value })} />
                  <Input className="rounded-none sm:col-span-6" aria-label="Implicación para el inmueble" placeholder="Implicación para el inmueble" value={r.implication} onChange={(e) => cambiar(r.id, { implication: e.target.value })} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Hallazgo con ficha ampliada (14 campos)
// ═════════════════════════════════════════════════════════════════════════

const NIVELES: RiskLevel[] = ["bajo", "medio", "alto", "critico"];

export function HallazgoIntegral({ f, index, onChange, onRemove, areaCampo }: {
  f: Finding; index: number; onChange: (p: Partial<Finding>) => void; onRemove: () => void;
  /** Selector de área del editor (con las áreas del plano). */
  areaCampo: React.ReactNode;
}) {
  const [abierta, setAbierta] = useState(false);
  const codigo = f.code || `H-${String(index + 1).padStart(2, "0")}`;
  const nivel = (f.level || "") as RiskLevel | "";
  return (
    <div className="border border-border bg-secondary/20 p-3 space-y-2">
      <div className="grid sm:grid-cols-12 gap-2 items-start">
        <Input className="rounded-none sm:col-span-2 font-mono text-xs" aria-label="Código" value={f.code ?? ""} placeholder={codigo} onChange={(e) => onChange({ code: e.target.value })} />
        <div className="sm:col-span-4">{areaCampo}</div>
        <div className="sm:col-span-3">
          <Select value={f.severity} onValueChange={(v) => onChange({ severity: v as Finding["severity"] })}>
            <SelectTrigger className="rounded-none" aria-label="Riesgo"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(SEVERITY_LABEL) as Finding["severity"][]).map((s) => <SelectItem key={s} value={s}>Riesgo {SEVERITY_LABEL[s].toLowerCase()}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-3 flex gap-1 justify-end">
          <Button type="button" variant="outline" className="rounded-none text-xs h-9" onClick={() => setAbierta((v) => !v)} aria-expanded={abierta}>
            {abierta ? <ChevronUp className="h-3.5 w-3.5 mr-1" /> : <ChevronDown className="h-3.5 w-3.5 mr-1" />}
            {abierta ? "Ocultar ficha" : "Ver ficha"}
          </Button>
          <Button type="button" size="icon" variant="ghost" className="h-9 w-9 shrink-0" onClick={onRemove} aria-label="Quitar">
            <Trash2 className="h-4 w-4 text-steel" />
          </Button>
        </div>
        <Textarea className="rounded-none sm:col-span-12 text-sm" rows={2} placeholder="Condición observada" aria-label="Condición observada" value={f.description} onChange={(e) => onChange({ description: e.target.value })} />
      </div>
      {abierta && (
        <div className="grid sm:grid-cols-12 gap-2 border-t border-border pt-2">
          <Input className="rounded-none sm:col-span-6" aria-label="Amenaza" placeholder="Amenaza" value={f.threat ?? ""} onChange={(e) => onChange({ threat: e.target.value })} />
          <Input className="rounded-none sm:col-span-6" aria-label="Evidencia" placeholder="Evidencia (foto, documento, entrevista…)" value={f.evidence ?? ""} onChange={(e) => onChange({ evidence: e.target.value })} />
          <Input className="rounded-none sm:col-span-6" aria-label="Control existente" placeholder="Control existente" value={f.controls ?? ""} onChange={(e) => onChange({ controls: e.target.value })} />
          <Input className="rounded-none sm:col-span-6" aria-label="Brecha" placeholder="Brecha" value={f.gap ?? ""} onChange={(e) => onChange({ gap: e.target.value })} />
          <Input className="rounded-none sm:col-span-12" aria-label="Vulnerabilidad" placeholder="Vulnerabilidad" value={f.vulnerability ?? ""} onChange={(e) => onChange({ vulnerability: e.target.value })} />
          <div className="sm:col-span-3">
            <Select value={f.pestelDimension || SIN} onValueChange={(v) => onChange({ pestelDimension: (v === SIN ? "" : v) as Finding["pestelDimension"] })}>
              <SelectTrigger className="rounded-none" aria-label="Dimensión PESTEL"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SIN}><span className="text-steel">Dimensión PESTEL</span></SelectItem>
                {DIMENSIONES_PESTEL.map((d) => <SelectItem key={d.id} value={d.id}>{d.letra} · {d.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select value={nivel || SIN} onValueChange={(v) => onChange({ level: (v === SIN ? "" : v) as Finding["level"] })}>
              <SelectTrigger className="rounded-none" aria-label="Nivel"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SIN}><span className="text-steel">Nivel (según el riesgo)</span></SelectItem>
                {NIVELES.map((n) => <SelectItem key={n} value={n}>Nivel {RISK_LEVEL_LABEL[n].toLowerCase()}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select value={f.module || SIN} onValueChange={(v) => onChange({ module: (v === SIN ? "" : v) as Finding["module"] })}>
              <SelectTrigger className="rounded-none" aria-label="Módulo de origen"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SIN}><span className="text-steel">Módulo de origen</span></SelectItem>
                {MODULOS_ORIGEN.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-3">
            <Select value={f.dataKind || SIN} onValueChange={(v) => onChange({ dataKind: (v === SIN ? "" : v) as Finding["dataKind"] })}>
              <SelectTrigger className="rounded-none" aria-label="Tipo de dato"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={SIN}><span className="text-steel">Tipo de dato</span></SelectItem>
                {TIPOS_DATO.map((t) => <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Input className="rounded-none sm:col-span-5" aria-label="Acción" placeholder="Acción" value={f.action ?? ""} onChange={(e) => onChange({ action: e.target.value })} />
          <Input className="rounded-none sm:col-span-4" aria-label="Responsable del hallazgo" placeholder="Responsable" value={f.responsible ?? ""} onChange={(e) => onChange({ responsible: e.target.value })} />
          <Input type="date" className="rounded-none sm:col-span-3" aria-label="Plazo" value={f.dueDate ?? ""} onChange={(e) => onChange({ dueDate: e.target.value })} />
          <Input className="rounded-none sm:col-span-12" aria-label="Indicador" placeholder="Indicador" value={f.indicator ?? ""} onChange={(e) => onChange({ indicator: e.target.value })} />
          <p className="sm:col-span-12 text-[11px] text-steel">Cada hallazgo aparece una sola vez con su módulo de origen. Si el asunto sale en varios módulos, intégralo aquí como hallazgo conjunto.</p>
        </div>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Riesgo: hallazgo, módulo, residual y "sin datos para la probabilidad"
// ═════════════════════════════════════════════════════════════════════════

export function RiesgoIntegralCampos({ r, onChange }: { r: Risk; onChange: (p: Partial<Risk>) => void }) {
  const rp = r.residualProbability ?? 0;
  const ri = r.residualImpact ?? 0;
  const nivelResidual = rp > 0 && ri > 0 ? riskLevel(rp * ri) : null;
  return (
    <div className="grid sm:grid-cols-12 gap-2 border-t border-border pt-2 mt-2">
      <Input className="rounded-none sm:col-span-3" aria-label="Hallazgo de origen" placeholder="Hallazgo (H-01)" value={r.findingCode ?? ""} onChange={(e) => onChange({ findingCode: e.target.value })} />
      <Input className="rounded-none sm:col-span-5" aria-label="Escenario" placeholder="Escenario concreto (p. ej. intrusión fuera del horario)" value={r.scenario ?? ""} onChange={(e) => onChange({ scenario: e.target.value })} />
      <div className="sm:col-span-4">
        <Select value={r.module || SIN} onValueChange={(v) => onChange({ module: (v === SIN ? "" : v) as Risk["module"] })}>
          <SelectTrigger className="rounded-none" aria-label="Módulo de origen del riesgo"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN}><span className="text-steel">Módulo de origen</span></SelectItem>
            {MODULOS_ORIGEN.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="sm:col-span-4">
        <Select value={String(rp)} onValueChange={(v) => onChange({ residualProbability: Number(v) })}>
          <SelectTrigger className="rounded-none" aria-label="Probabilidad residual"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="0"><span className="text-steel">Sin residual</span></SelectItem>
            {[1, 2, 3, 4, 5].map((p) => <SelectItem key={p} value={String(p)}>P. residual {p} · {PROBABILITY_LABEL[p]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="sm:col-span-4">
        <Select value={String(ri)} onValueChange={(v) => onChange({ residualImpact: Number(v) })}>
          <SelectTrigger className="rounded-none" aria-label="Impacto residual"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="0"><span className="text-steel">Sin residual</span></SelectItem>
            {[1, 2, 3, 4, 5].map((p) => <SelectItem key={p} value={String(p)}>I. residual {p} · {IMPACT_LABEL[p]}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="sm:col-span-4">
        {nivelResidual ? (
          <span className="inline-flex items-center justify-center px-2 h-9 text-[11px] uppercase tracking-wider text-white font-medium w-full" style={{ background: rgb(LEVEL_RGB[nivelResidual]) }}>
            Residual {RISK_LEVEL_LABEL[nivelResidual]} · {rp * ri}
          </span>
        ) : (
          <span className="inline-flex items-center justify-center px-2 h-9 text-[11px] text-steel border border-dashed border-border w-full">Sin riesgo residual</span>
        )}
      </div>
      <label className="sm:col-span-12 flex items-center gap-2 text-xs text-steel">
        <Checkbox checked={!!r.noProbabilityData} onCheckedChange={(v) => onChange({ noProbabilityData: v === true })} aria-label="No hay datos suficientes para estimar la probabilidad" />
        No hay datos suficientes para estimar la probabilidad (el documento lo indica)
      </label>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Plan de mejora: fecha, recurso, indicador y evidencia de cierre
// ═════════════════════════════════════════════════════════════════════════

export function AccionIntegralCampos({ a, onChange }: { a: Action; onChange: (p: Partial<Action>) => void }) {
  const observacion = accionEsObservacion(a);
  return (
    <div className="grid sm:grid-cols-12 gap-2 border-t border-border pt-2 mt-2">
      <Campo etiqueta="Fecha compromiso" className="sm:col-span-3">
        <Input type="date" className="rounded-none" value={a.dueDate ?? ""} onChange={(e) => onChange({ dueDate: e.target.value })} />
      </Campo>
      <Campo etiqueta="Recurso" className="sm:col-span-3">
        <Input className="rounded-none" value={a.resource ?? ""} placeholder="Personal, equipo o presupuesto" onChange={(e) => onChange({ resource: e.target.value })} />
      </Campo>
      <Campo etiqueta="Indicador" className="sm:col-span-3">
        <Input className="rounded-none" value={a.indicator ?? ""} placeholder="Cómo se mide" onChange={(e) => onChange({ indicator: e.target.value })} />
      </Campo>
      <Campo etiqueta="Evidencia de cierre" className="sm:col-span-3">
        <Input className="rounded-none" value={a.closureEvidence ?? ""} placeholder="Qué demuestra que se hizo" onChange={(e) => onChange({ closureEvidence: e.target.value })} />
      </Campo>
      {observacion && (
        <p className="sm:col-span-12 text-[11px] text-amber-800">
          <span className="inline-block border border-amber-400 bg-amber-50 px-1.5 mr-2 uppercase tracking-wider">Observación</span>
          {AVISO_OBSERVACION}
        </p>
      )}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Traer del diagnóstico del panel
// ═════════════════════════════════════════════════════════════════════════

export function TraerDelDiagnostico({ data, onAplicar }: { data: DocumentData; onAplicar: (d: DocumentData, aviso: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [trayendo, setTrayendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proyectos, setProyectos] = useState<ProyectoVisible[]>([]);
  const [diagnosticos, setDiagnosticos] = useState<DiagnosticoResumen[]>([]);
  const [elegido, setElegido] = useState<string | null>(data.integral?.assessmentId ?? null);
  const [confirmar, setConfirmar] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    let vivo = true;
    (async () => {
      setCargando(true);
      setError(null);
      try {
        const sb = clienteMdesr();
        const [p, d] = await Promise.all([listarProyectos(sb), listarDiagnosticos(sb)]);
        if (!vivo) return;
        setProyectos(p);
        setDiagnosticos(d);
      } catch (e) {
        if (vivo) setError(e instanceof Error ? e.message : errorMdesr(null, "No se pudieron leer los diagnósticos"));
      } finally {
        if (vivo) setCargando(false);
      }
    })();
    return () => { vivo = false; };
  }, [abierto]);

  const traer = async () => {
    if (!elegido) return;
    setTrayendo(true);
    setError(null);
    try {
      const exp = await cargarExpediente(clienteMdesr(), elegido);
      onAplicar(documentoConRegistroFotografico(exp, data), `Se trajeron los datos de ${exp.diagnostico.code}. Revisa y ajusta el texto antes de entregar.`);
      setAbierto(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el diagnóstico.");
    } finally {
      setTrayendo(false);
      setConfirmar(false);
    }
  };

  const pedirConfirmacion = () => (tieneListas(data) ? setConfirmar(true) : void traer());

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setAbierto(true)} className="rounded-none text-xs">
        <Download className="h-4 w-4 mr-1.5" /> Traer del diagnóstico
      </Button>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-w-2xl rounded-none">
          <DialogHeader>
            <DialogTitle className="font-display text-navy">Traer del diagnóstico</DialogTitle>
            <DialogDescription className="text-steel">
              Copia al documento la ficha, el PESTEL, los hallazgos, la matriz de riesgos y el plan de mejora del diagnóstico que elijas en
              el paso 3 (Diagnóstico) de su proyecto. Los textos que ya escribiste se conservan; solo se llenan los apartados vacíos.
            </DialogDescription>
          </DialogHeader>
          {cargando ? (
            <div className="py-8 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-steel" /></div>
          ) : error === MENSAJE_FALTA_10 ? (
            <p className="text-sm border border-amber-300 bg-amber-50 p-3 text-navy">{error}</p>
          ) : proyectos.length === 0 && !error ? (
            <p className="text-sm text-steel">
              No hay proyectos que puedas ver. Primero crea un proyecto en <Link to="/app/proyectos" className="underline">Proyectos</Link> y su diagnóstico en el paso 3 (Diagnóstico) del proyecto.
            </p>
          ) : diagnosticos.length === 0 && !error ? (
            <p className="text-sm text-steel">
              Aún no hay diagnósticos. Créalo en el paso 3 (Diagnóstico) de su proyecto, en <Link to="/app/proyectos" className="underline">Proyectos</Link>, y vuelve aquí para traer sus datos.
            </p>
          ) : (
            <SelectorDiagnostico proyectos={proyectos} diagnosticos={diagnosticos} valor={elegido} onCambio={setElegido} />
          )}
          {error && error !== MENSAJE_FALTA_10 && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" className="rounded-none text-xs" onClick={() => setAbierto(false)}>Cancelar</Button>
            <Button type="button" onClick={pedirConfirmacion} disabled={!elegido || trayendo || cargando}
              className="rounded-none bg-navy hover:bg-navy-deep text-smoke text-xs uppercase tracking-wider">
              {trayendo && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Traer datos
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Reemplazar las listas del documento?</AlertDialogTitle>
            <AlertDialogDescription>
              El documento ya tiene hallazgos, riesgos, acciones o factores PESTEL. Se reemplazarán por los del diagnóstico. Los textos de los apartados se conservan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void traer()}>Reemplazar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
