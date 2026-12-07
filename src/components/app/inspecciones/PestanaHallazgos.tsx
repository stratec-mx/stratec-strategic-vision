// Hallazgos con su ficha completa (enfoque criminológico) y su formulario.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Aviso, BotonSecundario, NivelBadge, Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  AYUDAS, AVISO_ETICA, DIMENSIONES_PESTEL, MODULOS_ORIGEN, PREFIJOS, SEVERIDADES, TIPOS_DATO, TIPOS_EVIDENCIA, TIPOS_HALLAZGO,
  TIPOS_VULNERABILIDAD, asegurarArea, borrar, conteoFotos, desligar, fechaCorta, fichasHallazgos, guardarHallazgo, guardarVulnerabilidad,
  ligar, normalizarTexto, posiblesDuplicados, siguienteCodigo, subirEvidencia,
  MdesrError, type DimensionPestel, type FichaJson, type Hallazgo, type ModuloOrigen, type TipoDato, type Vulnerabilidad,
} from "@/lib/mdesr";
import { rutaPaso } from "@/lib/proyectoPasos";
import { CampoArea, Campo, Confirmar, Encabezados, ListaSimple, Requiere15, celda, fila, sedeDeTrabajo, useEjecutar, type PropsPestana } from "./comun";

const TITULOS = [
  "Código", "Área", "Amenaza", "Evidencia", "PESTEL", "Controles", "Vulnerabilidad", "Nivel", "Acción", "Responsable", "Plazo",
  "Indicador", "Módulo", "Tipo de dato", "",
];

export function PestanaHallazgos(props: PropsPestana) {
  const { exp, ctx, editable, recargar } = props;
  const { ejecutar } = useEjecutar();
  const [form, setForm] = useState<{ hallazgo?: Hallazgo } | null>(null);
  const [aBorrar, setABorrar] = useState<Hallazgo | null>(null);
  const fichas = useMemo(() => fichasHallazgos(exp), [exp]);
  const duplicados = useMemo(() => posiblesDuplicados(exp.hallazgos), [exp.hallazgos]);
  const fotos = useMemo(() => conteoFotos(exp), [exp]);
  const codigo = (id: string) => exp.hallazgos.find((h) => h.id === id)?.code ?? "";

  return (
    <div>
      <Tarjeta titulo="Hallazgos"
        descripcion={`Cada hallazgo aparece una sola vez con su módulo de origen; si un asunto sale en varios módulos, intégralo en un hallazgo conjunto. ${AVISO_ETICA}`}
        acciones={editable ? (
          <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setForm({})}>
            <Plus className="mr-1 h-4 w-4" /> Agregar hallazgo
          </Button>
        ) : null}>
        {duplicados.length > 0 && (
          <Aviso>
            Parece repetido: intégralo en un hallazgo conjunto ({duplicados.map(([a, b]) => `${codigo(a)} y ${codigo(b)}`).join("; ")}).
          </Aviso>
        )}
        {fichas.length === 0 ? (
          <Vacio texto={editable
            ? "Todavía no hay hallazgos. Agrégalos aquí o desde una pregunta crítica contestada «No» en el Cuestionario."
            : "Este diagnóstico no tiene hallazgos."} />
        ) : (
          <div className="-mx-4 overflow-x-auto">
            <table className="w-full text-[12px]">
              <Encabezados titulos={TITULOS} />
              <tbody>
                {fichas.map((f) => {
                  const h = exp.hallazgos.find((x) => x.id === f.id)!;
                  return (
                    <tr key={f.id} className={fila}>
                      <td className={celda}>
                        <div className="font-mono font-semibold text-pn-texto">{f.codigo}</div>
                        <div className="min-w-[160px] text-pn-texto">{f.titulo}</div>
                        <div className="text-[11px] text-pn-sub">{TIPOS_HALLAZGO.label(h.finding_type)}</div>
                        {(fotos[f.id]?.antes || fotos[f.id]?.despues) ? (
                          <div className="mt-1 flex items-center gap-1 text-[11px] text-pn-sub"
                            title="Fotos para el registro fotográfico: antes (del hallazgo) y después (del cierre de sus acciones). No cuenta fotos retiradas ni con datos personales.">
                            <Camera className="h-3 w-3" aria-hidden />
                            <span>Antes {fotos[f.id].antes} · Después {fotos[f.id].despues}</span>
                          </div>
                        ) : null}
                      </td>
                      <td className={celda}>{f.area || "—"}</td>
                      <td className={celda}>{f.amenaza || "—"}</td>
                      <td className={celda}>{f.evidencia || "—"}</td>
                      <td className={celda}>{f.dimensionPestel ? DIMENSIONES_PESTEL.label(f.dimensionPestel) : "—"}</td>
                      <td className={celda}>{f.controles || "—"}</td>
                      <td className={celda}>{f.vulnerabilidad || "—"}</td>
                      <td className={celda}><NivelBadge nivel={f.nivel} bandas={ctx.biblioteca?.escala?.bandas} /></td>
                      <td className={celda}>{f.accion || <Link to={rutaPaso(exp.diagnostico.project_id, "tratamiento", exp.diagnostico.id)} className="text-pn-navy hover:underline">Definir en el paso 5 (Tratamiento)</Link>}</td>
                      <td className={celda}>{f.responsable || "—"}</td>
                      <td className={`${celda} whitespace-nowrap`}>{f.plazo ? fechaCorta(f.plazo) : "—"}</td>
                      <td className={celda}>{f.indicador || "—"}</td>
                      <td className={celda}>
                        {f.modulo ? MODULOS_ORIGEN.label(f.modulo) : "—"}
                        {f.modulosRelacionados.length > 0 && (
                          <div className="text-[11px] text-pn-sub">Conjunto con: {f.modulosRelacionados.map((m) => MODULOS_ORIGEN.label(m)).join(", ")}</div>
                        )}
                      </td>
                      <td className={celda}>{f.tipoDato ? TIPOS_DATO.label(f.tipoDato) : "—"}</td>
                      <td className={`${celda} whitespace-nowrap`}>
                        <button type="button" className="mr-2 text-pn-navy" aria-label={`${editable ? "Editar" : "Ver"} ${f.codigo}`} onClick={() => setForm({ hallazgo: h })}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {editable && (
                          <button type="button" className="text-red-700" aria-label={`Borrar ${f.codigo}`} onClick={() => setABorrar(h)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[12px] text-pn-sub">
          Acción, responsable, plazo e indicador vienen del plan de mejora: se definen en{" "}
          <Link to={rutaPaso(exp.diagnostico.project_id, "tratamiento", exp.diagnostico.id)} className="font-semibold text-pn-navy hover:underline">el paso 5: Tratamiento y seguimiento</Link>.
        </p>
      </Tarjeta>

      {form && (
        <FormularioHallazgo {...props} hallazgo={form.hallazgo} onCerrar={() => setForm(null)} />
      )}
      <Confirmar abierto={!!aBorrar} titulo={`¿Borrar ${aBorrar?.code ?? ""}?`} peligro accion="Borrar"
        descripcion="Se borra el hallazgo y sus ligas. Si está ligado a recomendaciones o evidencias, la base puede impedirlo."
        onCerrar={() => setABorrar(null)}
        onConfirmar={() => {
          const h = aBorrar;
          setABorrar(null);
          if (h) void ejecutar(async () => { await borrar(ctx.sb, "findings", h.id); await recargar(); }, "Hallazgo borrado");
        }} />
    </div>
  );
}

/** Datos para abrir el formulario desde una pregunta del cuestionario. */
export interface Semilla { question_id: string; source_module: ModuloOrigen | null; title: string; area_id?: string | null }

export function FormularioHallazgo({
  exp, ctx, editable, recargar, hallazgo, semilla, onCerrar,
}: PropsPestana & { hallazgo?: Hallazgo; semilla?: Semilla; onCerrar: () => void }) {
  const { sb } = ctx;
  const extras = exp.extras.columnas;
  const ed15 = editable && extras;
  const { ejecutar, ocupado } = useEjecutar();
  const ficha0: FichaJson = hallazgo?.ficha ?? {};
  const [h, setH] = useState({
    code: hallazgo?.code ?? siguienteCodigo(PREFIJOS.hallazgo, exp.hallazgos.map((x) => x.code)),
    title: hallazgo?.title ?? semilla?.title ?? "",
    description: hallazgo?.description ?? "",
    finding_type: hallazgo?.finding_type ?? "vulnerabilidad_observada" as Hallazgo["finding_type"],
    severity: hallazgo?.severity ?? (semilla ? "alta" : null) as Hallazgo["severity"],
    area_id: hallazgo?.area_id ?? semilla?.area_id ?? null as string | null,
    areaNueva: "",
    source_module: hallazgo?.source_module ?? semilla?.source_module ?? null as ModuloOrigen | null,
    data_kind: hallazgo?.data_kind ?? (semilla ? "dato" : null) as TipoDato | null,
    observed_at: hallazgo?.observed_at?.slice(0, 10) ?? "",
  });
  const [ficha, setFicha] = useState<FichaJson>(ficha0);
  const escIniciales = hallazgo ? exp.escHallazgos.filter((l) => l.b === hallazgo.id).map((l) => l.a) : [];
  const vulnIniciales = hallazgo ? exp.vulnHallazgos.filter((l) => l.b === hallazgo.id).map((l) => l.a) : [];
  const [escenarios, setEscenarios] = useState<string[]>(escIniciales);
  const [vulns, setVulns] = useState<string[]>(vulnIniciales);
  const [vulnNueva, setVulnNueva] = useState<{ description: string; vulnerability_type: Vulnerabilidad["vulnerability_type"] } | null>(null);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [tipoArchivo, setTipoArchivo] = useState<string>("foto");
  const [personales, setPersonales] = useState(false);

  const cambiar = <K extends keyof typeof h>(k: K, v: (typeof h)[K]) => setH((x) => ({ ...x, [k]: v }));
  const cambiarFicha = <K extends keyof FichaJson>(k: K, v: FichaJson[K]) => setFicha((x) => ({ ...x, [k]: v }));

  const repetido = h.title.trim() && exp.hallazgos.some((x) => x.id !== hallazgo?.id && normalizarTexto(x.title) === normalizarTexto(h.title));
  const archivosLigados = hallazgo ? exp.hallazgoEvidencias.filter((l) => l.a === hallazgo.id).length : 0;
  const recs = hallazgo ? exp.recHallazgos.filter((l) => l.b === hallazgo.id).length : 0;

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (h.title.trim().length < 3 || h.description.trim().length < 3) {
      await ejecutar(async () => { throw new MdesrError("Escribe el título y la condición observada."); });
      return;
    }
    const ok = await ejecutar(async () => {
      let areaId = h.area_id;
      const sede = sedeDeTrabajo(exp);
      if (!areaId && h.areaNueva.trim() && sede) areaId = await asegurarArea(sb, sede.id, h.areaNueva);
      const fichaLimpia: FichaJson = Object.fromEntries(
        Object.entries(ficha).filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v != null && String(v).trim() !== "")),
      );
      const id = await guardarHallazgo(sb, {
        id: hallazgo?.id, assessment_id: exp.diagnostico.id, code: h.code, title: h.title, description: h.description,
        finding_type: h.finding_type, severity: h.finding_type === "buena_practica" ? h.severity ?? null : h.severity, area_id: areaId,
        observed_at: h.observed_at || null, question_id: hallazgo ? hallazgo.question_id : semilla?.question_id ?? null,
        source_module: h.source_module, data_kind: h.data_kind, ficha: Object.keys(fichaLimpia).length ? fichaLimpia : null,
      }, exp.extras);
      // Ligas con escenarios y vulnerabilidades.
      for (const s of escenarios.filter((x) => !escIniciales.includes(x))) await ligar(sb, "risk_scenario_findings", s, id);
      for (const s of escIniciales.filter((x) => !escenarios.includes(x))) await desligar(sb, "risk_scenario_findings", s, id);
      const vulnsFinal = [...vulns];
      if (vulnNueva?.description.trim()) {
        const vid = await guardarVulnerabilidad(sb, {
          assessment_id: exp.diagnostico.id, code: siguienteCodigo(PREFIJOS.vulnerabilidad, exp.vulnerabilidades.map((v) => v.code)),
          description: vulnNueva.description, vulnerability_type: vulnNueva.vulnerability_type, area_id: areaId,
        });
        vulnsFinal.push(vid);
      }
      for (const v of vulnsFinal.filter((x) => !vulnIniciales.includes(x))) await ligar(sb, "vulnerability_findings", v, id);
      for (const v of vulnIniciales.filter((x) => !vulnsFinal.includes(x))) await desligar(sb, "vulnerability_findings", v, id);
      // Evidencia en archivos.
      for (const file of archivos) {
        const ev = await subirEvidencia(sb, {
          projectId: exp.diagnostico.project_id, assessmentId: exp.diagnostico.id, file,
          evidence_type: tipoArchivo as "foto", description: `${h.code} · ${h.title}`, contains_personal_data: personales,
        });
        await ligar(sb, "finding_evidence", id, ev.id);
      }
      await recargar();
    }, hallazgo ? "Hallazgo guardado" : `Hallazgo ${h.code} agregado`);
    if (ok) onCerrar();
  };

  const factorOpciones = exp.factores.map((f) => ({ id: f.id, label: `${DIMENSIONES_PESTEL.label(f.dimension)} · ${f.title}` }));

  return (
    <Sheet open onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{hallazgo ? `Hallazgo ${hallazgo.code}` : "Nuevo hallazgo"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">
            Registra la condición observada, no a personas. {semilla ? "Viene de una pregunta crítica contestada «No»." : ""}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <fieldset disabled={!editable} className="space-y-4">
            <div className="grid grid-cols-[120px_1fr] gap-3">
              <Campo id="h-code" etiqueta="Código">
                <Input id="h-code" className="h-9 font-mono" value={h.code} onChange={(e) => cambiar("code", e.target.value.toUpperCase())} />
              </Campo>
              <Campo id="h-title" etiqueta="Título">
                <Input id="h-title" className="h-9" value={h.title} maxLength={200} onChange={(e) => cambiar("title", e.target.value)} />
              </Campo>
            </div>
            {repetido && <Aviso>Parece repetido: intégralo en un hallazgo conjunto.</Aviso>}
            <Campo id="h-desc" etiqueta="Condición observada" ayuda={AYUDAS.hallazgo.condicion}>
              <Textarea id="h-desc" rows={3} value={h.description} onChange={(e) => cambiar("description", e.target.value)} />
            </Campo>
            <div className="grid gap-3 md:grid-cols-3">
              <Campo etiqueta="Tipo" ayuda={AYUDAS.hallazgo.tipo}>
                <ListaSimple etiqueta="Tipo de hallazgo" valor={h.finding_type} opciones={TIPOS_HALLAZGO}
                  onCambio={(v) => cambiar("finding_type", (v ?? "observacion") as Hallazgo["finding_type"])} />
              </Campo>
              <Campo etiqueta="Riesgo" ayuda={AYUDAS.hallazgo.riesgo}>
                <ListaSimple etiqueta="Riesgo" valor={h.severity} opciones={SEVERIDADES} vacio="Sin nivel de riesgo"
                  onCambio={(v) => cambiar("severity", v as Hallazgo["severity"])} />
              </Campo>
              <Campo id="h-fecha" etiqueta="Fecha de observación">
                <Input id="h-fecha" type="date" className="h-9" value={h.observed_at} onChange={(e) => cambiar("observed_at", e.target.value)} />
              </Campo>
            </div>
            <Campo etiqueta="Área o proceso" ayuda={AYUDAS.hallazgo.area}>
              <CampoArea exp={exp} areaId={h.area_id} nueva={h.areaNueva} disabled={!editable}
                onCambio={(a, n) => setH((x) => ({ ...x, area_id: a, areaNueva: n }))} />
            </Campo>
            <div className="grid gap-3 md:grid-cols-2">
              <Campo etiqueta="Módulo de origen" ayuda={<>{AYUDAS.hallazgo.modulo_origen} <Requiere15 activo={extras} /></>}>
                <ListaSimple etiqueta="Módulo de origen" valor={h.source_module} opciones={MODULOS_ORIGEN} vacio="Sin indicar" disabled={!ed15}
                  onCambio={(v) => cambiar("source_module", v as ModuloOrigen | null)} />
              </Campo>
              <Campo etiqueta="Tipo de dato" ayuda={<>{AYUDAS.hallazgo.tipo_dato} <Requiere15 activo={extras} /></>}>
                <ListaSimple etiqueta="Tipo de dato" valor={h.data_kind} opciones={TIPOS_DATO} vacio="Sin indicar" disabled={!ed15}
                  onCambio={(v) => cambiar("data_kind", v as TipoDato | null)} />
              </Campo>
            </div>
          </fieldset>

          <fieldset disabled={!ed15} className="space-y-3 rounded-md border border-pn-borde p-3">
            <legend className="px-1 text-[12px] font-medium text-pn-texto">Ficha del hallazgo <Requiere15 activo={extras} /></legend>
            <Campo id="h-evid" etiqueta="Evidencia (qué se vio, documento o registro)" ayuda={AYUDAS.hallazgo.evidencia}>
              <Textarea id="h-evid" rows={2} value={ficha.evidencia ?? ""} onChange={(e) => cambiarFicha("evidencia", e.target.value)} />
            </Campo>
            <div className="grid gap-3 md:grid-cols-2">
              <Campo id="h-ctrl" etiqueta="Controles observados" ayuda={AYUDAS.hallazgo.controles}>
                <Textarea id="h-ctrl" rows={2} value={ficha.controles ?? ""} onChange={(e) => cambiarFicha("controles", e.target.value)} />
              </Campo>
              <Campo id="h-brecha" etiqueta="Brecha" ayuda={AYUDAS.hallazgo.brecha}>
                <Textarea id="h-brecha" rows={2} value={ficha.brecha ?? ""} onChange={(e) => cambiarFicha("brecha", e.target.value)} />
              </Campo>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Campo etiqueta="Factor PESTEL" ayuda={AYUDAS.hallazgo.factor_pestel}>
                <ListaSimple etiqueta="Factor PESTEL" valor={ficha.pestel_factor_id ?? null} opciones={factorOpciones} vacio="Sin factor" disabled={!ed15}
                  onCambio={(v) => cambiarFicha("pestel_factor_id", v ?? undefined)} />
              </Campo>
              <Campo etiqueta="Dimensión PESTEL (si no hay factor)" ayuda={AYUDAS.hallazgo.dimension_pestel}>
                <ListaSimple etiqueta="Dimensión PESTEL" valor={ficha.dimension_pestel ?? null} opciones={DIMENSIONES_PESTEL} vacio="Sin dimensión" disabled={!ed15}
                  onCambio={(v) => cambiarFicha("dimension_pestel", (v ?? undefined) as DimensionPestel | undefined)} />
              </Campo>
            </div>
            <Campo id="h-amen" etiqueta="Amenaza (si todavía no hay escenario)" ayuda={AYUDAS.hallazgo.amenaza}>
              <Input id="h-amen" className="h-9" value={ficha.amenaza ?? ""} onChange={(e) => cambiarFicha("amenaza", e.target.value)} />
            </Campo>
            <fieldset>
              <legend className="mb-1 text-[12px] text-pn-sub">Hallazgo conjunto: también aparece en</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {MODULOS_ORIGEN.filter((m) => m.id !== h.source_module).map((m) => (
                  <label key={m.id} className="flex items-center gap-2 text-[12px]">
                    <Checkbox checked={(ficha.modulos_relacionados ?? []).includes(m.id)} disabled={!ed15} aria-label={`Relacionado con ${m.label}`}
                      onCheckedChange={(v) => {
                        const xs = ficha.modulos_relacionados ?? [];
                        cambiarFicha("modulos_relacionados", v ? [...new Set([...xs, m.id])] : xs.filter((x) => x !== m.id));
                      }} />
                    {m.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </fieldset>

          <fieldset disabled={!editable} className="space-y-3">
            <Campo etiqueta="Escenarios de riesgo ligados">
              {exp.escenarios.length === 0 ? <p className="text-[12px] text-pn-sub">Todavía no hay escenarios. Se registran en Amenazas y escenarios.</p> : (
                <div className="space-y-1">
                  {exp.escenarios.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-[12px]">
                      <Checkbox checked={escenarios.includes(s.id)} disabled={!editable} aria-label={`Escenario ${s.code}`}
                        onCheckedChange={(v) => setEscenarios((xs) => (v ? [...xs, s.id] : xs.filter((x) => x !== s.id)))} />
                      <span className="font-mono">{s.code}</span> {s.title}
                    </label>
                  ))}
                </div>
              )}
            </Campo>
            <Campo etiqueta="Vulnerabilidades" ayuda={AYUDAS.hallazgo.vulnerabilidades}>
              <div className="space-y-1">
                {exp.vulnerabilidades.map((v) => (
                  <label key={v.id} className="flex items-center gap-2 text-[12px]">
                    <Checkbox checked={vulns.includes(v.id)} disabled={!editable} aria-label={`Vulnerabilidad ${v.code}`}
                      onCheckedChange={(x) => setVulns((xs) => (x ? [...xs, v.id] : xs.filter((y) => y !== v.id)))} />
                    <span className="font-mono">{v.code}</span> {v.description}
                    <span className="text-pn-sub">({TIPOS_VULNERABILIDAD.label(v.vulnerability_type)})</span>
                  </label>
                ))}
                {editable && !vulnNueva && (
                  <BotonSecundario onClick={() => setVulnNueva({ description: "", vulnerability_type: "fisica" })}>
                    <Plus className="h-3.5 w-3.5" /> Nueva vulnerabilidad
                  </BotonSecundario>
                )}
                {vulnNueva && (
                  <div className="grid gap-2 md:grid-cols-[1fr_180px]">
                    <Input className="h-9" aria-label="Descripción de la vulnerabilidad" placeholder="Descripción de la vulnerabilidad" value={vulnNueva.description}
                      onChange={(e) => setVulnNueva({ ...vulnNueva, description: e.target.value })} />
                    <ListaSimple etiqueta="Tipo de vulnerabilidad" valor={vulnNueva.vulnerability_type} opciones={TIPOS_VULNERABILIDAD}
                      onCambio={(t) => setVulnNueva({ ...vulnNueva, vulnerability_type: (t ?? "fisica") as Vulnerabilidad["vulnerability_type"] })} />
                  </div>
                )}
              </div>
            </Campo>
            <Campo etiqueta="Archivos de evidencia"
              ayuda={archivosLigados ? `${archivosLigados} ${archivosLigados === 1 ? "archivo ligado" : "archivos ligados"}. Se consultan en la pestaña Evidencias.` : undefined}>
              {editable && (
                <div className="space-y-2">
                  <div className="grid gap-2 md:grid-cols-[1fr_180px]">
                    <Input type="file" multiple aria-label="Archivos de evidencia" className="h-9"
                      onChange={(e) => setArchivos([...(e.target.files ?? [])])} />
                    <ListaSimple etiqueta="Tipo de archivo" valor={tipoArchivo} opciones={TIPOS_EVIDENCIA} onCambio={(v) => setTipoArchivo(v ?? "foto")} />
                  </div>
                  <label className="flex items-center gap-2 text-[12px]">
                    <Checkbox checked={personales} onCheckedChange={(v) => setPersonales(!!v)} aria-label="Contiene datos personales" />
                    Contiene datos personales
                  </label>
                  <p className="text-[11px] text-pn-sub">Antes de subirla, recorta o borra rostros, placas, nombres y otros datos personales que no hagan falta.</p>
                </div>
              )}
            </Campo>
          </fieldset>

          {hallazgo && (
            <div className="rounded-md bg-pn-calido px-3 py-2 text-[12px] text-pn-sub">
              {recs ? `Ligado a ${recs} ${recs === 1 ? "recomendación" : "recomendaciones"}.` : "Sin recomendación todavía."} Acción, responsable, plazo e indicador se definen en{" "}
              <Link to={rutaPaso(exp.diagnostico.project_id, "tratamiento", exp.diagnostico.id)} className="font-semibold text-pn-navy hover:underline">el paso 5: Tratamiento y seguimiento</Link>.
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <BotonSecundario onClick={onCerrar}>{editable ? "Cancelar" : "Cerrar"}</BotonSecundario>
            {editable && (
              <Button type="submit" className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" disabled={ocupado}>Guardar hallazgo</Button>
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

