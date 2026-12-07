// Amenazas (del catálogo según el giro o libres), enfoque criminológico y
// escenarios de riesgo. La valoración se hace en el paso 4 (Riesgos).
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BotonSecundario, NivelBadge, Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  AYUDAS, AVISO_ETICA, DIMENSIONES_PESTEL, FENOMENOS, MdesrError, PREFIJOS, TIPOS_EVIDENCIA_AMENAZA, asegurarArea, borrar, guardarAmenaza,
  guardarEscenario, nivelEscenario, perfilDe, siguienteCodigo,
  type Amenaza, type AmenazaCatalogo, type Escenario, type Fenomeno, type TipoEvidenciaAmenaza,
} from "@/lib/mdesr";
import { rutaPaso } from "@/lib/proyectoPasos";
import {
  BotonLiga, Campo, CampoArea, Confirmar, Encabezados, ListaSimple, Requiere15, celda, fila, sedeDeTrabajo, useEjecutar, type PropsPestana,
} from "./comun";
import { Fuentes, ligasDe } from "./Fuentes";

export function PestanaAmenazas(props: PropsPestana) {
  const { exp, ctx, editable, recargar } = props;
  const { ejecutar } = useEjecutar();
  const [catalogo, setCatalogo] = useState(false);
  const [formAmenaza, setFormAmenaza] = useState<{ id?: string } | null>(null);
  const [formEsc, setFormEsc] = useState<{ escenario?: Escenario } | null>(null);
  const [aBorrar, setABorrar] = useState<{ tabla: "threats" | "risk_scenarios"; id: string; nombre: string } | null>(null);
  const factor = (id: string | null) => exp.factores.find((f) => f.id === id);

  return (
    <div>
      <Tarjeta titulo="Amenazas"
        descripcion="Separa el incidente registrado, el testimonio, la percepción y la hipótesis. Las cifras necesitan fuente."
        acciones={editable ? (
          <>
            <BotonSecundario onClick={() => setCatalogo(true)}><Plus className="h-3.5 w-3.5" /> Del catálogo</BotonSecundario>
            <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setFormAmenaza({})}>
              <Plus className="mr-1 h-4 w-4" /> Amenaza libre
            </Button>
          </>
        ) : null}>
        {exp.amenazas.length === 0 ? <Vacio texto={editable ? "Todavía no hay amenazas. Agrégalas del catálogo del giro o escribe una libre." : "Sin amenazas registradas."} /> : (
          <div className="-mx-4 overflow-x-auto">
            <table className="w-full text-[12px]">
              <Encabezados titulos={["Amenaza", "Fenómeno", "Tipo de evidencia", "Factor PESTEL", "Cifras", ""]} />
              <tbody>
                {exp.amenazas.map((t) => {
                  const f = factor(t.pestel_factor_id);
                  const nFuentes = ligasDe(exp, "threat_sources", t.id).length;
                  return (
                    <tr key={t.id} className={fila}>
                      <td className={celda}>
                        <div className="font-medium text-pn-texto">{t.name}</div>
                        {t.description && <div className="text-pn-sub">{t.description}</div>}
                        <div className="text-[11px] text-pn-sub">{t.is_intentional ? "Intencional" : "No intencional"}</div>
                      </td>
                      <td className={celda}>{FENOMENOS.label(t.phenomenon)}</td>
                      <td className={celda}>{t.evidence_kind ? TIPOS_EVIDENCIA_AMENAZA.label(t.evidence_kind) : "—"}</td>
                      <td className={celda}>{f ? `${DIMENSIONES_PESTEL.label(f.dimension)} · ${f.title}` : "—"}</td>
                      <td className={celda}>
                        {t.has_statistics
                          ? <span className={nFuentes ? "" : "font-semibold text-red-700"}>{nFuentes ? `${nFuentes} ${nFuentes === 1 ? "fuente" : "fuentes"}` : "Sin fuente"}</span>
                          : "—"}
                      </td>
                      <td className={`${celda} whitespace-nowrap`}>
                        <button type="button" className="mr-2 text-pn-navy" aria-label={`${editable ? "Editar" : "Ver"} ${t.name}`} onClick={() => setFormAmenaza({ id: t.id })}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {editable && !exp.escenarios.some((s) => s.threat_id === t.id) && (
                          <button type="button" className="text-red-700" aria-label={`Borrar ${t.name}`}
                            onClick={() => setABorrar({ tabla: "threats", id: t.id, nombre: t.name })}><Trash2 className="h-3.5 w-3.5" /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      <Tarjeta titulo="Enfoque criminológico" descripcion={AVISO_ETICA}>
        <div className="grid gap-4 text-[13px] md:grid-cols-2">
          <div>
            <h4 className="mb-1 font-semibold text-pn-texto">Oportunidad</h4>
            <p className="text-pn-sub">
              Un hecho delictivo suele requerir que coincidan un blanco atractivo o una víctima disponible, alguien con motivación
              y la falta de un guardián capaz (vigilancia, control o presencia). Describe qué condiciones del inmueble facilitan
              esa coincidencia y cuáles la impiden.
            </p>
          </div>
          <div>
            <h4 className="mb-1 font-semibold text-pn-texto">CPTED (prevención mediante el diseño del entorno)</h4>
            <ul className="list-disc pl-4 text-pn-sub">
              <li>Vigilancia natural: se ve quién se acerca y quién entra.</li>
              <li>Control de accesos: los accesos guían y limitan el paso.</li>
              <li>Refuerzo territorial: los límites del predio están claros.</li>
              <li>Mantenimiento: el lugar se ve cuidado y atendido.</li>
            </ul>
          </div>
        </div>
        <p className="mt-3 text-[12px] text-pn-sub">Los patrones de incidentes se reportan con su fuente y sin datos personales.</p>
      </Tarjeta>

      <Tarjeta titulo="Escenarios de riesgo"
        descripcion="Escenarios concretos (por ejemplo, «Intrusión fuera del horario» o «Conato de incendio en cocina»). La probabilidad, el impacto y el nivel se valoran en el paso 4 (Riesgos)."
        acciones={editable ? (
          <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setFormEsc({})} disabled={!exp.amenazas.length}>
            <Plus className="mr-1 h-4 w-4" /> Agregar escenario
          </Button>
        ) : null}>
        {editable && !exp.amenazas.length && <p className="mb-2 text-[12px] text-pn-sub">Primero registra una amenaza: cada escenario parte de una.</p>}
        {exp.escenarios.length === 0 ? <Vacio texto="Todavía no hay escenarios." /> : (
          <div className="-mx-4 overflow-x-auto">
            <table className="w-full text-[12px]">
              <Encabezados titulos={["Código", "Escenario", "Amenaza", "Área", "Nivel vigente", ""]} />
              <tbody>
                {[...exp.escenarios].sort((a, b) => a.code.localeCompare(b.code)).map((s) => (
                  <tr key={s.id} className={fila}>
                    <td className={`${celda} font-mono font-semibold`}>{s.code}</td>
                    <td className={celda}>
                      <div className="font-medium text-pn-texto">{s.title}</div>
                      <div className="text-pn-sub">{[s.cause && `Causa: ${s.cause}`, `Consecuencia: ${s.consequence}`].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className={celda}>{exp.amenazas.find((t) => t.id === s.threat_id)?.name ?? "—"}</td>
                    <td className={celda}>{exp.areas.find((a) => a.id === s.area_id)?.name ?? "—"}</td>
                    <td className={celda}>
                      <NivelBadge nivel={nivelEscenario(exp.evaluaciones, s.id)} bandas={ctx.biblioteca?.escala?.bandas} />
                      <div><Link to={rutaPaso(exp.diagnostico.project_id, "riesgos", exp.diagnostico.id)} className="text-[11px] font-semibold text-pn-navy hover:underline">Valorar en el paso 4 (Riesgos)</Link></div>
                    </td>
                    <td className={`${celda} whitespace-nowrap`}>
                      <button type="button" className="mr-2 text-pn-navy" aria-label={`${editable ? "Editar" : "Ver"} ${s.code}`} onClick={() => setFormEsc({ escenario: s })}>
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {editable && !exp.evaluaciones.some((x) => x.risk_scenario_id === s.id) && (
                        <button type="button" className="text-red-700" aria-label={`Borrar ${s.code}`}
                          onClick={() => setABorrar({ tabla: "risk_scenarios", id: s.id, nombre: s.code })}><Trash2 className="h-3.5 w-3.5" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      {catalogo && <Catalogo {...props} onCerrar={() => setCatalogo(false)} />}
      {formAmenaza && <FormularioAmenaza {...props} amenazaId={formAmenaza.id} onCerrar={() => setFormAmenaza(null)} onCreada={(id) => setFormAmenaza({ id })} />}
      {formEsc && <FormularioEscenario {...props} escenario={formEsc.escenario} onCerrar={() => setFormEsc(null)} />}
      <Confirmar abierto={!!aBorrar} titulo={`¿Borrar ${aBorrar?.nombre ?? ""}?`} peligro accion="Borrar"
        descripcion={aBorrar?.tabla === "threats"
          ? "Se borra la amenaza con sus fuentes ligadas."
          : "Se borra el escenario con sus ligas y tratamientos."}
        onCerrar={() => setABorrar(null)}
        onConfirmar={() => {
          const x = aBorrar;
          setABorrar(null);
          if (x) void ejecutar(async () => { await borrar(ctx.sb, x.tabla, x.id); await recargar(); }, "Borrado");
        }} />
    </div>
  );
}

/** Amenazas del catálogo que corresponden al giro (o todas). */
const delGiro = (cat: AmenazaCatalogo[], giro: string | null) =>
  giro ? cat.filter((a) => a.sector_modules.includes(`giro:${giro}`)) : cat;

function Catalogo({ exp, ctx, recargar, onCerrar }: PropsPestana & { onCerrar: () => void }) {
  const { ejecutar, ocupado } = useEjecutar();
  const giro = perfilDe(exp.diagnostico, exp.instrumentos).giro;
  const [todo, setTodo] = useState(!giro);
  const cat = useMemo(() => ctx.biblioteca?.amenazas ?? [], [ctx.biblioteca]);
  const lista = useMemo(() => (todo ? cat : delGiro(cat, giro)), [cat, giro, todo]);
  const yaEsta = (id: string) => exp.amenazas.some((t) => t.threat_catalog_id === id);

  const agregar = (a: AmenazaCatalogo) => ejecutar(async () => {
    await guardarAmenaza(ctx.sb, {
      assessment_id: exp.diagnostico.id, threat_catalog_id: a.id, name: a.name, phenomenon: a.phenomenon,
      description: a.description, is_intentional: a.phenomenon === "delictivo",
    }, exp.extras);
    await recargar();
  }, `«${a.name}» agregada`);

  return (
    <Sheet open onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">Catálogo de amenazas</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">
            {giro ? "Se muestran las amenazas típicas del giro del diagnóstico." : "El diagnóstico no tiene giro: se muestra todo el catálogo."}
          </SheetDescription>
        </SheetHeader>
        {giro && (
          <label className="mt-4 flex items-center gap-2 text-[13px]">
            <Checkbox checked={todo} onCheckedChange={(v) => setTodo(!!v)} aria-label="Ver todo el catálogo" /> Ver todo el catálogo
          </label>
        )}
        {cat.length === 0 ? <Vacio texto="El catálogo está vacío. Falta correr el script 15." /> : (
          <ul className="mt-4 divide-y divide-pn-borde">
            {lista.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-3 py-2 text-[13px]">
                <span>
                  <span className="mr-1 font-mono text-[11px] text-pn-sub">{a.code}</span>
                  <span className="font-medium text-pn-texto">{a.name}</span>
                  <span className="block text-[12px] text-pn-sub">{FENOMENOS.label(a.phenomenon)}{a.description ? ` · ${a.description}` : ""}</span>
                </span>
                {yaEsta(a.id) ? <span className="text-[12px] text-pn-sub">Agregada</span>
                  : <BotonLiga disabled={ocupado} onClick={() => void agregar(a)}>Agregar</BotonLiga>}
              </li>
            ))}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  );
}

function FormularioAmenaza({
  exp, ctx, editable, recargar, amenazaId, onCerrar, onCreada,
}: PropsPestana & { amenazaId?: string; onCerrar: () => void; onCreada: (id: string) => void }) {
  const extras = exp.extras.columnas;
  const { ejecutar, ocupado } = useEjecutar();
  const actual = amenazaId ? exp.amenazas.find((t) => t.id === amenazaId) : undefined;
  const [a, setA] = useState<Partial<Amenaza>>(() => actual ?? { name: "", phenomenon: "delictivo", is_intentional: true, has_statistics: false });
  const cambiar = <K extends keyof Amenaza>(k: K, v: Amenaza[K] | null) => setA((x) => ({ ...x, [k]: v }));

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    let nueva = "";
    const ok = await ejecutar(async () => {
      if (!a.name?.trim()) throw new MdesrError("Escribe el nombre de la amenaza.");
      nueva = await guardarAmenaza(ctx.sb, {
        ...a, id: amenazaId, assessment_id: exp.diagnostico.id, name: a.name, phenomenon: (a.phenomenon ?? "delictivo") as Fenomeno,
      }, exp.extras);
      await recargar();
    }, amenazaId ? "Amenaza guardada" : "Amenaza agregada");
    if (ok && !amenazaId && nueva) onCreada(nueva);
    else if (ok) onCerrar();
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{amenazaId ? "Amenaza" : "Nueva amenaza"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">{AVISO_ETICA}</SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <fieldset disabled={!editable} className="space-y-4">
            <Campo id="am-nom" etiqueta="Amenaza" ayuda={AYUDAS.amenaza.nombre}><Input id="am-nom" className="h-9" value={a.name ?? ""} onChange={(e) => cambiar("name", e.target.value)} /></Campo>
            <Campo id="am-desc" etiqueta="Descripción"><Textarea id="am-desc" rows={2} value={a.description ?? ""} onChange={(e) => cambiar("description", e.target.value)} /></Campo>
            <div className="grid gap-3 md:grid-cols-2">
              <Campo etiqueta="Fenómeno" ayuda={AYUDAS.amenaza.fenomeno}>
                <ListaSimple etiqueta="Fenómeno" valor={a.phenomenon ?? "delictivo"} opciones={FENOMENOS} disabled={!editable}
                  onCambio={(v) => cambiar("phenomenon", (v ?? "delictivo") as Fenomeno)} />
              </Campo>
              <Campo etiqueta="Tipo de evidencia" ayuda={<>{AYUDAS.amenaza.tipo_evidencia} <Requiere15 activo={extras} /></>}>
                <ListaSimple etiqueta="Tipo de evidencia" valor={a.evidence_kind ?? null} opciones={TIPOS_EVIDENCIA_AMENAZA} vacio="Sin indicar"
                  disabled={!editable || !extras} onCambio={(v) => cambiar("evidence_kind", v as TipoEvidenciaAmenaza | null)} />
              </Campo>
            </div>
            <Campo etiqueta="Factor PESTEL relacionado" ayuda={AYUDAS.amenaza.factor_pestel}>
              <ListaSimple etiqueta="Factor PESTEL relacionado" valor={a.pestel_factor_id ?? null} vacio="Sin factor" disabled={!editable}
                opciones={exp.factores.map((f) => ({ id: f.id, label: `${DIMENSIONES_PESTEL.label(f.dimension)} · ${f.title}` }))}
                onCambio={(v) => cambiar("pestel_factor_id", v)} />
            </Campo>
            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-[13px]">
                <Checkbox checked={!!a.is_intentional} aria-label="Intencional" onCheckedChange={(v) => cambiar("is_intentional", !!v)} /> Intencional
              </label>
              <label className="flex items-center gap-2 text-[13px]">
                <Checkbox checked={!!a.has_statistics} aria-label="Incluye cifras" onCheckedChange={(v) => cambiar("has_statistics", !!v)} /> Incluye cifras (necesita fuente)
              </label>
            </div>
          </fieldset>
          {editable && (
            <div className="flex justify-end gap-2">
              <BotonSecundario onClick={onCerrar}>Cerrar</BotonSecundario>
              <Button type="submit" className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" disabled={ocupado}>Guardar amenaza</Button>
            </div>
          )}
        </form>
        <div className="mt-6">
          <h4 className="mb-2 text-[13px] font-semibold text-pn-texto">Fuentes formales</h4>
          {amenazaId
            ? <Fuentes exp={exp} ctx={ctx} editable={editable} recargar={recargar} tabla="threat_sources" registroId={amenazaId} />
            : <p className="text-[12px] text-pn-sub">Guarda la amenaza para ligar sus fuentes.</p>}
        </div>
        {!editable && <div className="mt-4 flex justify-end"><BotonSecundario onClick={onCerrar}>Cerrar</BotonSecundario></div>}
      </SheetContent>
    </Sheet>
  );
}

function FormularioEscenario({
  exp, ctx, editable, recargar, escenario, onCerrar,
}: PropsPestana & { escenario?: Escenario; onCerrar: () => void }) {
  const { ejecutar, ocupado } = useEjecutar();
  const [e, setE] = useState({
    code: escenario?.code ?? siguienteCodigo(PREFIJOS.escenario, exp.escenarios.map((x) => x.code)),
    title: escenario?.title ?? "",
    threat_id: escenario?.threat_id ?? exp.amenazas[0]?.id ?? null as string | null,
    cause: escenario?.cause ?? "",
    consequence: escenario?.consequence ?? "",
    description: escenario?.description ?? "",
    area_id: escenario?.area_id ?? null as string | null,
    areaNueva: "",
  });
  const cambiar = <K extends keyof typeof e>(k: K, v: (typeof e)[K]) => setE((x) => ({ ...x, [k]: v }));

  const guardar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const ok = await ejecutar(async () => {
      if (!e.title.trim() || !e.consequence.trim()) throw new MdesrError("Escribe el escenario y su consecuencia.");
      if (!e.threat_id) throw new MdesrError("Elige la amenaza del escenario.");
      let areaId = e.area_id;
      const sede = sedeDeTrabajo(exp);
      if (!areaId && e.areaNueva.trim() && sede) areaId = await asegurarArea(ctx.sb, sede.id, e.areaNueva);
      await guardarEscenario(ctx.sb, {
        id: escenario?.id, assessment_id: exp.diagnostico.id, code: e.code, title: e.title, threat_id: e.threat_id,
        cause: e.cause, consequence: e.consequence, description: e.description, area_id: areaId,
      });
      await recargar();
    }, escenario ? "Escenario guardado" : `Escenario ${e.code} agregado`);
    if (ok) onCerrar();
  };

  return (
    <Sheet open onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{escenario ? `Escenario ${escenario.code}` : "Nuevo escenario"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">Un escenario concreto: qué puede pasar, dónde, por qué y con qué consecuencia.</SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <fieldset disabled={!editable} className="space-y-4">
            <div className="grid grid-cols-[120px_1fr] gap-3">
              <Campo id="es-code" etiqueta="Código"><Input id="es-code" className="h-9 font-mono" value={e.code} onChange={(x) => cambiar("code", x.target.value.toUpperCase())} /></Campo>
              <Campo id="es-tit" etiqueta="Escenario" ayuda={AYUDAS.escenario.titulo}>
                <Input id="es-tit" className="h-9" placeholder="Intrusión fuera del horario" value={e.title} onChange={(x) => cambiar("title", x.target.value)} />
              </Campo>
            </div>
            <Campo etiqueta="Amenaza">
              <ListaSimple etiqueta="Amenaza del escenario" valor={e.threat_id} disabled={!editable}
                opciones={exp.amenazas.map((t) => ({ id: t.id, label: t.name }))} onCambio={(v) => cambiar("threat_id", v)} />
            </Campo>
            <Campo id="es-causa" etiqueta="Causa o condición que lo facilita" ayuda={AYUDAS.escenario.causa}>
              <Textarea id="es-causa" rows={2} value={e.cause} onChange={(x) => cambiar("cause", x.target.value)} />
            </Campo>
            <Campo id="es-cons" etiqueta="Consecuencia" ayuda={AYUDAS.escenario.consecuencia}>
              <Textarea id="es-cons" rows={2} value={e.consequence} onChange={(x) => cambiar("consequence", x.target.value)} />
            </Campo>
            <Campo id="es-desc" etiqueta="Descripción (opcional)">
              <Textarea id="es-desc" rows={2} value={e.description} onChange={(x) => cambiar("description", x.target.value)} />
            </Campo>
            <Campo etiqueta="Área" ayuda={AYUDAS.escenario.area}>
              <CampoArea exp={exp} areaId={e.area_id} nueva={e.areaNueva} disabled={!editable}
                onCambio={(a, n) => setE((x) => ({ ...x, area_id: a, areaNueva: n }))} />
            </Campo>
          </fieldset>
          <p className="text-[12px] text-pn-sub">
            Probabilidad, impacto, controles y nivel se registran en{" "}
            <Link to={rutaPaso(exp.diagnostico.project_id, "riesgos", exp.diagnostico.id)} className="font-semibold text-pn-navy hover:underline">el paso 4 (Riesgos)</Link>.
          </p>
          <div className="flex justify-end gap-2">
            <BotonSecundario onClick={onCerrar}>{editable ? "Cancelar" : "Cerrar"}</BotonSecundario>
            {editable && <Button type="submit" className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" disabled={ocupado}>Guardar escenario</Button>}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
