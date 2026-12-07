// Alta de un diagnóstico: proyecto, sede, tipo, giro, módulos y fechas de campo.
import { useEffect, useMemo, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { Aviso, BotonSecundario } from "@/components/app/mdesr/ui";
import {
  AYUDAS, GIROS, MODULOS_INTEGRALES, TIPOS_DIAGNOSTICO, asegurarObjetoEstudio, codigoDiagnostico, crearDiagnostico, crearSede,
  listarSedes, objetosDelProyecto, puedeCrearDiagnostico,
  type Diagnostico, type Giro, type ModuloIntegral, type ProyectoVisible, type Sede,
} from "@/lib/mdesr";
import { Campo, ListaSimple, Requiere15, useEjecutar } from "./comun";

/** Proyectos activos donde la persona puede crear diagnósticos. */
export const proyectosParaAlta = (ctx: Pick<ContextoMdesr, "proyectos" | "sesion" | "funciones">): ProyectoVisible[] =>
  ctx.proyectos.filter((p) => p.status === "activo" && puedeCrearDiagnostico(ctx.sesion, ctx.funciones[p.id] ?? []));

export function NuevoDiagnostico({
  ctx, abierto, onCerrar, onCreado,
}: { ctx: ContextoMdesr; abierto: boolean; onCerrar: () => void; onCreado: (id: string) => void }) {
  const { sb, biblioteca, extras, diagnosticos } = ctx;
  const { ejecutar, ocupado } = useEjecutar();
  const opciones = useMemo(() => proyectosParaAlta(ctx), [ctx]);
  const [proyectoId, setProyectoId] = useState<string | null>(opciones.length === 1 ? opciones[0].id : null);
  const proyecto = opciones.find((p) => p.id === proyectoId) ?? null;
  const [objetoId, setObjetoId] = useState<string | null>(null);
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [cargandoSedes, setCargandoSedes] = useState(false);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [nuevaSede, setNuevaSede] = useState<{ abierta: boolean; nombre: string; municipio: string }>({ abierta: false, nombre: "", municipio: "" });
  const [kind, setKind] = useState<Diagnostico["kind"]>("diagnostico_inicial");
  const [anterior, setAnterior] = useState<string | null>(null);
  const [giro, setGiro] = useState<Giro | null>(null);
  const [modulos, setModulos] = useState<ModuloIntegral[]>([]);
  const [inicio, setInicio] = useState("");
  const [fin, setFin] = useState("");

  const delProyecto = diagnosticos.filter((d) => d.project_id === proyectoId);
  const folio = proyecto ? codigoDiagnostico(proyecto.code, delProyecto.map((d) => d.code)) : "";

  // Sedes del objeto de estudio del proyecto (solo lectura; el objeto se crea al guardar si no existe).
  useEffect(() => {
    let vigente = true;
    setObjetoId(null);
    setSedes([]);
    setSiteId(null);
    if (!proyectoId) return;
    setCargandoSedes(true);
    (async () => {
      try {
        const objetos = await objetosDelProyecto(sb, proyectoId);
        // Solo las sedes del objeto que usará el diagnóstico: la base (script 15)
        // rechaza una sede de otro objeto de estudio.
        const ss = objetos.length ? await listarSedes(sb, [objetos[0].id]) : [];
        if (!vigente) return;
        setObjetoId(objetos[0]?.id ?? null);
        setSedes(ss);
        setSiteId(ss.find((s) => s.is_primary)?.id ?? ss[0]?.id ?? null);
      } catch {
        if (vigente) setSedes([]);
      } finally {
        if (vigente) setCargandoSedes(false);
      }
    })();
    return () => { vigente = false; };
  }, [sb, proyectoId]);

  const elegirGiro = (g: string | null) => {
    const id = g as Giro | null;
    setGiro(id);
    setModulos(id ? [...(GIROS.find((x) => x.id === id)?.modulosSugeridos ?? [])] : []);
  };
  const alternarModulo = (m: ModuloIntegral, si: boolean) =>
    setModulos((xs) => (si ? [...new Set([...xs, m])] : xs.filter((x) => x !== m)));

  const agregarSede = () => ejecutar(async () => {
    if (!proyecto) return;
    const obj = objetoId ?? await asegurarObjetoEstudio(sb, proyecto);
    setObjetoId(obj);
    const id = await crearSede(sb, obj, { name: nuevaSede.nombre, municipality: nuevaSede.municipio });
    setSedes(await listarSedes(sb, [obj]));
    setSiteId(id);
    setNuevaSede({ abierta: false, nombre: "", municipio: "" });
  }, "Sede agregada");

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proyecto || !biblioteca) return;
    const creado = { id: "" };
    const ok = await ejecutar(async () => {
      const obj = objetoId ?? await asegurarObjetoEstudio(sb, proyecto);
      creado.id = await crearDiagnostico(sb, {
        proyecto, objetoId: obj, siteId, kind, previousId: kind === "rediagnostico" ? anterior : null, giro, modulos,
        fieldwork_start: inicio || null, fieldwork_end: fin || null, biblioteca,
        codigosExistentes: delProyecto.map((d) => d.code), extras,
      });
    }, `Diagnóstico ${folio} creado`);
    if (ok && creado.id) onCreado(creado.id);
  };

  return (
    <Sheet open={abierto} onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">Nuevo diagnóstico</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">
            El Diagnóstico Integral de Seguridad siempre lleva el tronco común. El giro agrega preguntas y amenazas típicas; los módulos agregan sus instrumentos.
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <Campo etiqueta="Proyecto">
            <ListaSimple etiqueta="Proyecto del diagnóstico" valor={proyectoId} onCambio={setProyectoId}
              opciones={opciones.map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` }))} />
          </Campo>
          {proyecto && (
            <p className="text-[12px] text-pn-sub">
              Cliente: {proyecto.client_name} · Folio del diagnóstico: <span className="font-mono text-pn-texto">{folio}</span>
            </p>
          )}

          {proyecto && (
            <Campo etiqueta="Sede evaluada" ayuda="Si el inmueble tiene plano, súbelo desde Inmuebles y sedes.">
              {cargandoSedes ? <Loader2 className="h-4 w-4 animate-spin text-pn-sub" aria-label="Cargando sedes" /> : (
                <>
                  {sedes.length > 0 && (
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <ListaSimple etiqueta="Sede" valor={siteId} onCambio={setSiteId} disabled={!extras.columnas}
                          opciones={sedes.map((s) => ({ id: s.id, label: [s.name, s.municipality].filter(Boolean).join(" · ") }))} />
                      </div>
                      <Requiere15 activo={extras.columnas} />
                    </div>
                  )}
                  {sedes.length === 0 && !nuevaSede.abierta && (
                    <p className="text-[12px] text-pn-sub">Este proyecto todavía no tiene sedes registradas.</p>
                  )}
                  {!nuevaSede.abierta ? (
                    <BotonSecundario onClick={() => setNuevaSede({ ...nuevaSede, abierta: true })}>
                      <Plus className="h-3.5 w-3.5" /> Agregar sede
                    </BotonSecundario>
                  ) : (
                    <div className="space-y-2 rounded-md border border-pn-borde p-3">
                      <Input className="h-9" aria-label="Nombre de la sede" placeholder="Nombre de la sede (p. ej. Sucursal Centro)"
                        value={nuevaSede.nombre} onChange={(e) => setNuevaSede({ ...nuevaSede, nombre: e.target.value })} />
                      <Input className="h-9" aria-label="Municipio" placeholder="Municipio"
                        value={nuevaSede.municipio} onChange={(e) => setNuevaSede({ ...nuevaSede, municipio: e.target.value })} />
                      <div className="flex gap-2">
                        <Button type="button" className="h-8 bg-pn-navy text-[12px]" disabled={ocupado || nuevaSede.nombre.trim().length < 2}
                          onClick={() => void agregarSede()}>Guardar sede</Button>
                        <BotonSecundario onClick={() => setNuevaSede({ abierta: false, nombre: "", municipio: "" })}>Cancelar</BotonSecundario>
                      </div>
                    </div>
                  )}
                  {!extras.columnas && sedes.length > 0 && (
                    <p className="text-[11px] text-amber-800">Sin el script 15 la sede no queda ligada al diagnóstico.</p>
                  )}
                </>
              )}
            </Campo>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Tipo" ayuda={AYUDAS.diagnostico.tipo}>
              <ListaSimple etiqueta="Tipo de diagnóstico" valor={kind} onCambio={(v) => setKind((v ?? "diagnostico_inicial") as Diagnostico["kind"])}
                opciones={TIPOS_DIAGNOSTICO} />
            </Campo>
            {kind === "rediagnostico" && (
              <Campo etiqueta="Diagnóstico anterior">
                <ListaSimple etiqueta="Diagnóstico anterior" valor={anterior} onCambio={setAnterior}
                  opciones={delProyecto.map((d) => ({ id: d.id, label: d.code }))} />
                {delProyecto.length === 0 && <p className="text-[11px] text-pn-sub">Este proyecto no tiene diagnósticos anteriores.</p>}
              </Campo>
            )}
          </div>

          <Campo etiqueta="Giro del inmueble" ayuda={`${AYUDAS.diagnostico.giro} Al elegirlo se marcan los módulos sugeridos; puedes cambiarlos.`}>
            <ListaSimple etiqueta="Giro" valor={giro} onCambio={elegirGiro} opciones={GIROS} vacio="Sin giro (solo tronco común)" />
          </Campo>

          <fieldset className="space-y-2">
            <legend className="text-[12px] text-pn-sub">Módulos</legend>
            {MODULOS_INTEGRALES.map((m) => (
              <label key={m.id} className="flex items-start gap-2 rounded-md border border-pn-borde px-3 py-2 text-[13px]">
                <Checkbox className="mt-0.5" checked={modulos.includes(m.id)} aria-label={m.label}
                  onCheckedChange={(v) => alternarModulo(m.id, !!v)} />
                <span>
                  <span className="font-medium text-pn-texto">{m.label}</span>
                  <span className="block text-[12px] text-pn-sub">{m.descripcion}</span>
                  {m.aviso && <span className="mt-1 block text-[11px] text-amber-800">{m.aviso}</span>}
                </span>
              </label>
            ))}
          </fieldset>

          <div className="grid grid-cols-2 gap-3">
            <Campo id="nd-inicio" etiqueta="Inicio del trabajo de campo" ayuda={AYUDAS.diagnostico.trabajo_campo}>
              <Input id="nd-inicio" type="date" className="h-9" value={inicio} onChange={(e) => setInicio(e.target.value)} />
            </Campo>
            <Campo id="nd-fin" etiqueta="Fin del trabajo de campo">
              <Input id="nd-fin" type="date" className="h-9" value={fin} onChange={(e) => setFin(e.target.value)} />
            </Campo>
          </div>

          {!biblioteca?.metodologia && <Aviso>Falta la biblioteca del script 15: no se puede crear el diagnóstico.</Aviso>}

          <div className="flex justify-end gap-2 pt-2">
            <BotonSecundario onClick={onCerrar}>Cancelar</BotonSecundario>
            <Button type="submit" className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90"
              disabled={ocupado || !proyecto || !biblioteca?.metodologia || (kind === "rediagnostico" && !anterior)}>
              {ocupado && <Loader2 className="mr-1 h-4 w-4 animate-spin" />} Crear diagnóstico
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
