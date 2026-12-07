// Ficha: ficha técnica, método, perfil del inmueble, resumen ejecutivo, giro y
// módulos, sede, trabajo de campo y visitas.
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BotonSecundario, Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import {
  AYUDAS, AVISO_PERFIL, CIRCULACION, GIROS, MODULOS_INTEGRALES, TECNICAS, actualizarDiagnostico, cambiarModulos, crearSede,
  fechaCorta, instrumentosPara, perfilDe, registrarVisita,
  type Circulacion, type Giro, type ModuloIntegral, type PerfilIntegral, type Tecnica,
} from "@/lib/mdesr";
import { Campo, Confirmar, ListaSimple, Requiere15, useEjecutar, type PropsPestana } from "./comun";

type Texto<K extends string> = { k: K; etiqueta: string; largo?: boolean };
const P = AYUDAS.perfil;

const CAMPOS_PERFIL: (Texto<keyof PerfilIntegral["perfil"]> & { ayuda: string })[] = [
  { k: "horarios", etiqueta: "Horarios de operación", ayuda: P.horarios },
  { k: "turnos", etiqueta: "Turnos", ayuda: P.turnos },
  { k: "aforo", etiqueta: "Aforo (y de dónde sale el dato)", ayuda: P.aforo },
  { k: "poblacion", etiqueta: "Población usuaria", ayuda: P.poblacion },
  { k: "accesos", etiqueta: "Accesos", largo: true, ayuda: P.accesos },
  { k: "areas_criticas", etiqueta: "Áreas críticas", largo: true, ayuda: P.areas_criticas },
  { k: "entorno", etiqueta: "Entorno observado", largo: true, ayuda: P.entorno },
];

export function PestanaFicha({ exp, ctx, editable, recargar }: PropsPestana) {
  const { sb, biblioteca, sesion } = ctx;
  const d = exp.diagnostico;
  const extras = exp.extras.columnas;
  const { ejecutar, ocupado } = useEjecutar();
  const inicial = useMemo(() => perfilDe(d, exp.instrumentos), [d, exp.instrumentos]);
  const [perfil, setPerfil] = useState<PerfilIntegral>(inicial);
  const [summary, setSummary] = useState(d.summary ?? "");
  const [inicio, setInicio] = useState(d.fieldwork_start ?? "");
  const [fin, setFin] = useState(d.fieldwork_end ?? "");
  const [siteId, setSiteId] = useState<string | null>(d.site_id ?? null);
  const [giro, setGiro] = useState<Giro | null>(inicial.giro);
  const [modulos, setModulos] = useState<ModuloIntegral[]>(inicial.modulos);
  const [confirmarModulos, setConfirmarModulos] = useState<number | null>(null);
  const [sedeNueva, setSedeNueva] = useState<{ nombre: string; municipio: string } | null>(null);
  const [visita, setVisita] = useState({ fecha: "", resumen: "", detalles: "" });

  const ed15 = editable && extras;
  const ficha = <K extends keyof PerfilIntegral["ficha"]>(k: K, v: PerfilIntegral["ficha"][K]) =>
    setPerfil((p) => ({ ...p, ficha: { ...p.ficha, [k]: v } }));
  const metodo = <K extends keyof PerfilIntegral["metodo"]>(k: K, v: PerfilIntegral["metodo"][K]) =>
    setPerfil((p) => ({ ...p, metodo: { ...p.metodo, [k]: v } }));
  const datoPerfil = (k: keyof PerfilIntegral["perfil"], v: string) => setPerfil((p) => ({ ...p, perfil: { ...p.perfil, [k]: v } }));
  const resumen = (k: "prioridades" | "fortalezas", v: string) => setPerfil((p) => ({ ...p, resumen: { ...(p.resumen ?? {}), [k]: v } }));

  const guardar = () => ejecutar(async () => {
    await actualizarDiagnostico(sb, d.id, {
      summary, fieldwork_start: inicio || null, fieldwork_end: fin || null,
      ...(extras ? { site_id: siteId, integral_profile: { ...perfil, giro: inicial.giro, modulos: inicial.modulos } } : {}),
    }, exp.extras);
    await recargar();
  }, "Ficha guardada");

  // Giro y módulos: cuántas respuestas se borrarían.
  const cambiaModulos = giro !== inicial.giro || [...modulos].sort().join() !== [...inicial.modulos].sort().join();
  const respuestasQueSeBorran = () => {
    if (!biblioteca) return 0;
    const quedan = new Set(instrumentosPara(giro, modulos, biblioteca).map((i) => i.versionId));
    const salen = new Set(exp.instrumentos.filter((i) => !quedan.has(i.versionId)).map((i) => i.versionId));
    const preguntas = new Set(exp.preguntas.filter((q) => salen.has(q.instrument_version_id)).map((q) => q.id));
    return exp.respuestas.filter((r) => preguntas.has(r.question_id)).length;
  };
  const aplicarModulos = () => ejecutar(async () => {
    if (!biblioteca) return;
    await cambiarModulos(sb, exp, giro, modulos, biblioteca);
    await recargar();
  }, "Giro y módulos actualizados");
  const pedirAplicar = () => {
    const n = respuestasQueSeBorran();
    if (n > 0) setConfirmarModulos(n);
    else void aplicarModulos();
  };

  const agregarSede = () => ejecutar(async () => {
    if (!sedeNueva) return;
    const id = await crearSede(sb, d.study_object_id, { name: sedeNueva.nombre, municipality: sedeNueva.municipio });
    setSedeNueva(null);
    if (extras && editable) setSiteId(id);
    await recargar();
  }, "Sede agregada");

  const guardarVisita = () => ejecutar(async () => {
    await registrarVisita(sb, {
      project_id: d.project_id, assessment_id: d.id,
      occurred_at: visita.fecha ? new Date(`${visita.fecha}T12:00:00`).toISOString() : new Date().toISOString(),
      summary: visita.resumen, details: visita.detalles, author_id: sesion.userId,
    });
    setVisita({ fecha: "", resumen: "", detalles: "" });
    await recargar();
  }, "Visita registrada");

  const texto = (id: string, valor: string | undefined, onCambio: (v: string) => void, habilitado: boolean, largo = false) =>
    largo
      ? <Textarea id={id} rows={2} value={valor ?? ""} onChange={(e) => onCambio(e.target.value)} disabled={!habilitado} />
      : <Input id={id} className="h-9" value={valor ?? ""} onChange={(e) => onCambio(e.target.value)} disabled={!habilitado} />;

  return (
    <div>
      <Tarjeta titulo="Ficha técnica" descripcion="Portada del documento: responsable, versión, circulación, periodo evaluado y alcance."
        acciones={<Requiere15 activo={extras} />}>
        <div className="grid gap-3 md:grid-cols-3">
          <Campo id="f-resp" etiqueta="Responsable (puesto o función)" ayuda={AYUDAS.ficha.responsable}>{texto("f-resp", perfil.ficha.responsable, (v) => ficha("responsable", v), ed15)}</Campo>
          <Campo id="f-ver" etiqueta="Versión del documento" ayuda={AYUDAS.ficha.version_doc}>{texto("f-ver", perfil.ficha.version_doc, (v) => ficha("version_doc", v), ed15)}</Campo>
          <Campo etiqueta="Nivel de circulación" ayuda={AYUDAS.ficha.circulacion}>
            <ListaSimple etiqueta="Nivel de circulación" valor={perfil.ficha.circulacion ?? null} disabled={!ed15}
              onCambio={(v) => ficha("circulacion", (v ?? undefined) as Circulacion | undefined)} opciones={CIRCULACION} vacio="Sin indicar" />
          </Campo>
          <Campo id="f-desde" etiqueta="Periodo evaluado: desde" ayuda={AYUDAS.ficha.periodo}>
            <Input id="f-desde" type="date" className="h-9" value={perfil.ficha.periodo_desde ?? ""} disabled={!ed15}
              onChange={(e) => ficha("periodo_desde", e.target.value)} />
          </Campo>
          <Campo id="f-hasta" etiqueta="Periodo evaluado: hasta">
            <Input id="f-hasta" type="date" className="h-9" value={perfil.ficha.periodo_hasta ?? ""} disabled={!ed15}
              onChange={(e) => ficha("periodo_hasta", e.target.value)} />
          </Campo>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Campo id="f-inc" etiqueta="Qué se revisó" ayuda={AYUDAS.ficha.alcance_incluye}>{texto("f-inc", perfil.ficha.alcance_incluye, (v) => ficha("alcance_incluye", v), ed15, true)}</Campo>
          <Campo id="f-exc" etiqueta="Qué quedó fuera" ayuda={AYUDAS.ficha.alcance_excluye}>{texto("f-exc", perfil.ficha.alcance_excluye, (v) => ficha("alcance_excluye", v), ed15, true)}</Campo>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Alcance y método" acciones={<Requiere15 activo={extras} />}>
        <fieldset className="mb-3">
          <legend className="mb-1 text-[12px] text-pn-sub">Técnicas</legend>
          <p className="mb-1.5 text-[11px] text-pn-sub">{AYUDAS.metodo.tecnicas}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {TECNICAS.map((t) => (
              <label key={t.id} className="flex items-center gap-2 text-[13px]">
                <Checkbox checked={(perfil.metodo.tecnicas ?? []).includes(t.id)} disabled={!ed15} aria-label={t.label}
                  onCheckedChange={(v) => {
                    const xs = perfil.metodo.tecnicas ?? [];
                    metodo("tecnicas", (v ? [...new Set([...xs, t.id])] : xs.filter((x) => x !== t.id)) as Tecnica[]);
                  }} />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-3 md:grid-cols-3">
          <Campo id="m-areas" etiqueta="Áreas revisadas" ayuda={AYUDAS.metodo.areas_revisadas}>{texto("m-areas", perfil.metodo.areas_revisadas, (v) => metodo("areas_revisadas", v), ed15, true)}</Campo>
          <Campo id="m-fuentes" etiqueta="Fuentes" ayuda={AYUDAS.metodo.fuentes}>{texto("m-fuentes", perfil.metodo.fuentes, (v) => metodo("fuentes", v), ed15, true)}</Campo>
          <Campo id="m-lim" etiqueta="Limitaciones" ayuda={AYUDAS.metodo.limitaciones}>{texto("m-lim", perfil.metodo.limitaciones, (v) => metodo("limitaciones", v), ed15, true)}</Campo>
        </div>
      </Tarjeta>

      <Tarjeta titulo="Perfil del inmueble y su entorno" descripcion={AVISO_PERFIL} acciones={<Requiere15 activo={extras} />}>
        <div className="grid gap-3 md:grid-cols-2">
          {CAMPOS_PERFIL.map((c) => (
            <Campo key={c.k} id={`p-${c.k}`} etiqueta={c.etiqueta} ayuda={c.ayuda}>
              {texto(`p-${c.k}`, perfil.perfil[c.k], (v) => datoPerfil(c.k, v), ed15, c.largo)}
            </Campo>
          ))}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Resumen ejecutivo" descripcion="De 3 a 5 prioridades, riesgos de atención inmediata, fortalezas, acciones y plazos, y limitaciones.">
        <Campo id="r-sum" etiqueta="Resumen">
          <Textarea id="r-sum" rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} disabled={!editable} />
        </Campo>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Campo id="r-prio" etiqueta="Prioridades" ayuda={AYUDAS.resumen.prioridades}>{texto("r-prio", perfil.resumen?.prioridades, (v) => resumen("prioridades", v), ed15, true)}</Campo>
          <Campo id="r-fort" etiqueta="Fortalezas" ayuda={AYUDAS.resumen.fortalezas}>{texto("r-fort", perfil.resumen?.fortalezas, (v) => resumen("fortalezas", v), ed15, true)}</Campo>
        </div>
        {!extras && <p className="mt-2 text-[11px] text-amber-800">Prioridades y fortalezas requieren el script 15.</p>}
      </Tarjeta>

      <Tarjeta titulo="Sede y trabajo de campo">
        <div className="grid gap-3 md:grid-cols-3">
          <Campo etiqueta="Sede evaluada" ayuda={<>{AYUDAS.diagnostico.sede} <Requiere15 activo={extras} /></>}>
            <ListaSimple etiqueta="Sede evaluada" valor={siteId} onCambio={setSiteId} disabled={!ed15} vacio="Sin elegir"
              opciones={exp.sedes.map((s) => ({ id: s.id, label: [s.name, s.municipality].filter(Boolean).join(" · ") }))} />
          </Campo>
          <Campo id="c-inicio" etiqueta="Inicio del trabajo de campo" ayuda={AYUDAS.diagnostico.trabajo_campo}>
            <Input id="c-inicio" type="date" className="h-9" value={inicio} onChange={(e) => setInicio(e.target.value)} disabled={!editable} />
          </Campo>
          <Campo id="c-fin" etiqueta="Fin del trabajo de campo">
            <Input id="c-fin" type="date" className="h-9" value={fin} onChange={(e) => setFin(e.target.value)} disabled={!editable} />
          </Campo>
        </div>
        {editable && (
          <div className="mt-3">
            {!sedeNueva ? (
              <BotonSecundario onClick={() => setSedeNueva({ nombre: "", municipio: "" })}><Plus className="h-3.5 w-3.5" /> Agregar sede</BotonSecundario>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <Input className="h-9 w-56" aria-label="Nombre de la sede" placeholder="Nombre de la sede" value={sedeNueva.nombre}
                  onChange={(e) => setSedeNueva({ ...sedeNueva, nombre: e.target.value })} />
                <Input className="h-9 w-44" aria-label="Municipio" placeholder="Municipio" value={sedeNueva.municipio}
                  onChange={(e) => setSedeNueva({ ...sedeNueva, municipio: e.target.value })} />
                <Button type="button" className="h-9 bg-pn-navy text-[13px]" disabled={ocupado || sedeNueva.nombre.trim().length < 2}
                  onClick={() => void agregarSede()}>Guardar sede</Button>
                <BotonSecundario onClick={() => setSedeNueva(null)}>Cancelar</BotonSecundario>
              </div>
            )}
            <p className="mt-1 text-[11px] text-pn-sub">Si el inmueble tiene plano, súbelo desde Inmuebles y sedes.</p>
          </div>
        )}
      </Tarjeta>

      {editable && (
        <div className="mb-6 flex justify-end">
          <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" disabled={ocupado} onClick={() => void guardar()}>Guardar ficha</Button>
        </div>
      )}

      <Tarjeta titulo="Giro y módulos"
        descripcion="El giro agrega sus preguntas y amenazas típicas; cada módulo agrega su instrumento. Al quitar un módulo se borran sus respuestas."
        acciones={editable && cambiaModulos
          ? <Button className="h-9 bg-pn-navy text-[13px]" disabled={ocupado || !biblioteca} onClick={pedirAplicar}>Aplicar giro y módulos</Button>
          : null}>
        <div className="grid gap-3 md:grid-cols-[260px_1fr]">
          <Campo etiqueta="Giro" ayuda={AYUDAS.diagnostico.giro}>
            <ListaSimple etiqueta="Giro del diagnóstico" valor={giro} disabled={!editable} vacio="Sin giro (solo tronco común)" opciones={GIROS}
              onCambio={(v) => setGiro(v as Giro | null)} />
          </Campo>
          <fieldset className="space-y-1.5">
            <legend className="text-[12px] text-pn-sub">Módulos</legend>
            {MODULOS_INTEGRALES.map((m) => (
              <label key={m.id} className="flex items-start gap-2 text-[13px]">
                <Checkbox className="mt-0.5" checked={modulos.includes(m.id)} disabled={!editable} aria-label={m.label}
                  onCheckedChange={(v) => setModulos((xs) => (v ? [...new Set([...xs, m.id])] : xs.filter((x) => x !== m.id)))} />
                <span>
                  {m.label}
                  {m.aviso && <span className="block text-[11px] text-pn-sub">{m.aviso}</span>}
                </span>
              </label>
            ))}
          </fieldset>
        </div>
        <p className="mt-2 text-[12px] text-pn-sub">
          Instrumentos aplicados: {exp.instrumentos.length ? exp.instrumentos.map((i) => i.code).join(", ") : "ninguno"}.
        </p>
      </Tarjeta>

      <Tarjeta titulo="Visitas y trabajo de campo" descripcion="Bitácora de visitas al inmueble. Queda en la bitácora del proyecto.">
        {exp.visitas.filter((v) => v.entry_type === "visita").length === 0 ? <Vacio texto="Todavía no hay visitas registradas." /> : (
          <ul className="mb-3 divide-y divide-pn-borde text-[13px]">
            {exp.visitas.filter((v) => v.entry_type === "visita").map((v) => (
              <li key={v.id} className="py-2">
                <span className="font-medium text-pn-texto">{fechaCorta(v.occurred_at)}</span> · {v.summary}
                {v.details && <div className="text-[12px] text-pn-sub">{v.details}</div>}
                <div className="text-[11px] text-pn-sub">{ctx.nombres[v.author_id] ?? ""}</div>
              </li>
            ))}
          </ul>
        )}
        {sesion.userId && (
          <div className="grid gap-2 md:grid-cols-[160px_1fr_auto]">
            <Input type="date" className="h-9" aria-label="Fecha de la visita" value={visita.fecha} onChange={(e) => setVisita({ ...visita, fecha: e.target.value })} />
            <div className="space-y-2">
              <Input className="h-9" aria-label="Resumen de la visita" placeholder="Resumen (p. ej. Recorrido nocturno de accesos)" value={visita.resumen}
                onChange={(e) => setVisita({ ...visita, resumen: e.target.value })} />
              <Textarea rows={2} aria-label="Detalles de la visita" placeholder="Detalles (sin nombres de personas)" value={visita.detalles}
                onChange={(e) => setVisita({ ...visita, detalles: e.target.value })} />
            </div>
            <Button type="button" className="h-9 bg-pn-navy text-[13px]" disabled={ocupado || visita.resumen.trim().length < 3}
              onClick={() => void guardarVisita()}>Registrar visita</Button>
          </div>
        )}
      </Tarjeta>

      <Confirmar abierto={confirmarModulos != null} titulo="¿Cambiar giro y módulos?" peligro accion="Sí, cambiar"
        descripcion={`Se borrarán ${confirmarModulos ?? 0} respuestas de los instrumentos que se quitan. Esta acción no se puede deshacer.`}
        onCerrar={() => setConfirmarModulos(null)} onConfirmar={() => { setConfirmarModulos(null); void aplicarModulos(); }} />
    </div>
  );
}
