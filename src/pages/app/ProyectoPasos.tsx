// Proyecto por pasos: /app/proyectos/:id/:paso?diagnostico=...
//   1 Datos del proyecto y equipo  2 Inmueble y plano  3 Diagnóstico
//   4 Riesgos  5 Tratamiento y seguimiento  6 Informe
// El proyecto y el diagnóstico se eligen una vez y viajan en la URL. La
// navegación es libre: se puede ir a cualquier paso, regresar a editar y
// agregar; solo se avisa si un paso anterior sigue pendiente. Los pasos 2, 4 y
// 5 (y algunas partes del 3) se pueden omitir con motivo, sin borrar nada.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useContextoMdesr, type ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { Aviso, Cargando, Tarjeta, Vacio } from "@/components/app/mdesr/ui";
import { NuevoDiagnostico, proyectosParaAlta } from "@/components/app/inspecciones/NuevoDiagnostico";
import { BarraPasos } from "@/components/app/proyecto/BarraPasos";
import { CandadoPaso } from "@/components/app/proyecto/CandadoPaso";
import { PanelOmision } from "@/components/app/proyecto/PanelOmision";
import { bloqueoOmision } from "@/components/app/proyecto/omitir";
import { PasoInmueble } from "@/components/app/proyecto/PasoInmueble";
import { useInmueblesDelProyecto } from "@/components/app/proyecto/inmuebles";
import { PasoInforme } from "@/components/app/proyecto/PasoInforme";
import type { DocumentoProyecto } from "@/components/app/proyecto/informe";
import {
  ESTADOS_DIAGNOSTICO, MENSAJE_FALTA_10, MENSAJE_FALTA_15, motivoCandado, puedePreparar,
  type DiagnosticoResumen, type Sede,
} from "@/lib/mdesr";
import { CLAVES_OMISION, OMISIONES, PARTES_DIAGNOSTICO, omisionesDe, type ClaveOmision } from "@/lib/mdesr/omisiones";
import { etiquetaSector, puedeMarcarFases } from "@/lib/proyectos";
import {
  PASO_INICIAL, esPaso, estadoPasos, pasoDe, pendientesAntes, rutaPaso, type IdPaso,
} from "@/lib/proyectoPasos";
import { ProyectoDetalle } from "./Proyectos";
import { ExpedienteDiagnostico } from "./Inspecciones";
import { esPestana, type IdPestana } from "@/components/app/proyecto/pestanasDiagnostico";
import { RiesgosDiagnostico } from "./Riesgos";
import { TratamientoDiagnostico } from "./Tratamiento";

const SIN_FUNCION = "Tu usuario puede consultar este diagnóstico, pero no cambiarlo: hace falta estar asignado al proyecto como elaborador, apoyo de campo o consultor validador.";

/** Fases, equipo y documentos del proyecto (para el estado de cada paso). */
function useDatosProyecto(ctx: ContextoMdesr, id: string, clienteId: string | null) {
  const { sb } = ctx;
  const [fases, setFases] = useState<Record<number, string | undefined>>({});
  const [equipo, setEquipo] = useState(0);
  const [documentos, setDocumentos] = useState<DocumentoProyecto[]>([]);

  const cargar = useCallback(async () => {
    const [f, m, d] = await Promise.all([
      sb.from("project_phases").select("phase, status").eq("project_id", id),
      sb.from("project_members").select("id").eq("project_id", id).is("removed_at", null),
      clienteId
        ? sb.from("documents").select("id, folio, title, template, status, updated_at, client_id, assessment:data->integral->>assessmentId")
          .eq("client_id", clienteId).order("updated_at", { ascending: false })
        : Promise.resolve({ data: [], error: null }),
    ]);
    setFases(Object.fromEntries(((f.data ?? []) as { phase: number; status: string }[]).map((x) => [x.phase, x.status])));
    setEquipo(((m.data ?? []) as unknown[]).length);
    setDocumentos(d.error ? [] : ((d.data ?? []) as DocumentoProyecto[]));
  }, [sb, id, clienteId]);

  useEffect(() => { void cargar(); }, [cargar]);
  return { fases, equipo, documentos, cargar };
}

export default function ProyectoPasos() {
  const { id = "", paso: pasoUrl } = useParams();
  const [params, setParams] = useSearchParams();
  const ctx = useContextoMdesr();
  const { sesion, funciones, extras } = ctx;
  const proyecto = ctx.proyectos.find((p) => p.id === id) ?? null;
  const { fases, equipo, documentos, cargar: cargarDatos } = useDatosProyecto(ctx, id, proyecto?.client_id ?? null);
  const [version, setVersion] = useState(0);
  const [alta, setAlta] = useState(false);
  // Recién creado: todavía no llega en el listado, pero ya es de este proyecto.
  const [recienCreado, setRecienCreado] = useState<string | null>(null);
  const [diagAjeno, setDiagAjeno] = useState(false);
  // Los inmuebles de la base se leen en cualquier paso: el estado del paso 2 no cambia según el paso abierto.
  const inmuebles = useInmueblesDelProyecto(ctx.sb, id, true);

  // Diagnósticos del proyecto (el más reciente primero). Si la URL no trae uno, se usa el más reciente.
  // Solo se acepta el de la URL si es de este proyecto.
  const diags = useMemo(() => ctx.diagnosticos.filter((d) => d.project_id === id), [ctx.diagnosticos, id]);
  const diagUrl = params.get("diagnostico");
  const urlValida = !!diagUrl && (diags.some((d) => d.id === diagUrl) || diagUrl === recienCreado);
  const diagId = (urlValida ? diagUrl : diags[0]?.id) ?? null;
  const diag: DiagnosticoResumen | null = diags.find((d) => d.id === diagId) ?? null;

  // Un diagnóstico de otro proyecto (o borrado) en la URL: se cambia por el más reciente de este proyecto.
  useEffect(() => {
    if (ctx.cargando || !diagUrl || urlValida || !ctx.proyectos.some((p) => p.id === id)) return;
    setDiagAjeno(true);
    setParams((p) => {
      const q = new URLSearchParams(p);
      if (diags[0]) q.set("diagnostico", diags[0].id);
      else q.delete("diagnostico");
      q.delete("pestana");
      return q;
    }, { replace: true });
  }, [ctx.cargando, ctx.proyectos, diagUrl, urlValida, diags, id, setParams]);
  const idsDiags = new Set(diags.map((d) => d.id));
  const docsProyecto = documentos.filter((d) => d.assessment && idsDiags.has(d.assessment));

  const omisiones = omisionesDe(diag?.integral_profile);
  const omitidas: ReadonlySet<ClaveOmision> = new Set(CLAVES_OMISION.filter((c) => omisiones[c]));
  const estados = estadoPasos({
    proyecto, equipo, fases, omisiones, diagnosticos: diags.length, escenarios: diag?.escenarios ?? 0,
    inmuebles: inmuebles.length + (diag?.site_id ? 1 : 0), documentos: docsProyecto.map((d) => d.status),
  });

  const misFunciones = funciones[id] ?? [];
  const editable = !!diag && puedePreparar(sesion, misFunciones, diag, proyecto);
  // Omitir o reactivar cambia el diagnóstico: pide lo mismo que editarlo.
  const motivoBloqueo = diag && !editable
    ? motivoCandado(diag, proyecto)
      ? "Para omitir o reactivar, el diagnóstico debe estar en borrador y el proyecto Activo."
      : SIN_FUNCION
    : null;
  const puedeFases = puedeMarcarFases(sesion, misFunciones, true, true);

  // Tras un cambio (proyecto, equipo, fases, omisiones) se recargan el contexto
  // (permisos, estados) y los datos del proyecto, sin remontar lo que está abierto:
  // así no se pierde lo que se está capturando en la ficha o la percepción.
  const { recargar } = ctx;
  const refrescarDatos = useCallback(async () => {
    await Promise.all([recargar(), cargarDatos()]);
  }, [recargar, cargarDatos]);
  // Solo el cambio de estado del diagnóstico (regresar a borrador) remonta el contenido.
  const refrescar = useCallback(async () => {
    await refrescarDatos();
    setVersion((v) => v + 1);
  }, [refrescarDatos]);

  if (pasoUrl !== undefined && !esPaso(pasoUrl)) return <Navigate to={rutaPaso(id, PASO_INICIAL, diagUrl)} replace />;
  const paso: IdPaso = esPaso(pasoUrl) ? pasoUrl : PASO_INICIAL;

  if (ctx.falta10) return <Aviso>{MENSAJE_FALTA_10}</Aviso>;
  if (ctx.cargando && !proyecto) return <Cargando texto="Cargando el proyecto" />;
  if (!proyecto) {
    return (
      <div className="rounded-lg border border-pn-borde bg-white px-6 py-14 text-center">
        <p className="text-sm text-pn-texto">{ctx.error ?? "No existe ese proyecto o no estás asignado a él."}</p>
        <Link to="/app/proyectos" className="mt-3 inline-block text-xs font-semibold text-pn-navy hover:underline">Volver a Proyectos</Link>
      </div>
    );
  }

  const elegirDiag = (nuevo: string) => { setDiagAjeno(false); setParams((p) => {
    const q = new URLSearchParams(p);
    q.set("diagnostico", nuevo);
    q.delete("pestana");
    return q;
  }); };
  const pestana = params.get("pestana");
  const cambiarPestana = (p: IdPestana) => setParams((x) => {
    const q = new URLSearchParams(x);
    q.set("pestana", p);
    return q;
  }, { replace: true });

  const ctxAlta: ContextoMdesr = { ...ctx, proyectos: ctx.proyectos.filter((p) => p.id === id) };
  const puedeAlta = !ctx.falta15 && proyectosParaAlta(ctxAlta).length > 0;
  const pendientes = pendientesAntes(estados, paso);
  const conDiag = paso === "diagnostico" || paso === "riesgos" || paso === "tratamiento" || paso === "informe";

  const idBloqueoPartes = "bloqueo-partes-diagnostico";
  const omision = (clave: ClaveOmision, etiqueta?: string, compacto?: boolean) => (
    <PanelOmision key={clave} ctx={ctx} clave={clave} diag={diag} proyectoId={id} editable={editable} motivoBloqueo={motivoBloqueo}
      puedeFases={puedeFases} variosDiagnosticos={diags.length > 1} inmuebles={inmuebles.length} etiqueta={etiqueta}
      compacto={compacto} idBloqueo={compacto ? idBloqueoPartes : undefined} alCambiar={refrescarDatos} />
  );
  const bloqueoPartes = bloqueoOmision(ctx, diag, editable, motivoBloqueo);
  const sinDiagnostico = (que: string) => (
    <Tarjeta titulo="Sin diagnóstico">
      <Vacio texto={`${que} parte del diagnóstico del proyecto. Créalo en el paso 3.`} />
      <div className="pb-3 text-center text-[13px]">
        <Link to={rutaPaso(id, "diagnostico")} className="font-semibold text-pn-navy hover:underline">Ir al paso 3: Diagnóstico</Link>
      </div>
    </Tarjeta>
  );

  return (
    <div>
      <PageHeader
        eyebrow={`${proyecto.code}${proyecto.is_demo ? " · demostración" : ""}`}
        title={proyecto.name}
        description={`${proyecto.client_name} · ${etiquetaSector(proyecto.sector_module)}`}
        actions={
          <Link to="/app/proyectos" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-pn-borde bg-white px-3.5 text-[13px] font-medium text-pn-texto hover:bg-pn-calido">
            <ArrowLeft className="h-3.5 w-3.5" /> Proyectos
          </Link>
        }
      />

      <BarraPasos proyectoId={id} actual={paso} estados={estados} diagnosticoId={diagId} />

      {diagAjeno && (
        <Aviso>Ese diagnóstico no es de este proyecto; se abrió el más reciente.</Aviso>
      )}

      {pendientes.length > 0 && (
        <p role="note" className="mb-4 rounded-lg border border-pn-borde bg-white px-4 py-2.5 text-[13px] text-pn-sub">
          {pendientes.length === 1 ? "Un paso anterior sigue pendiente" : "Hay pasos anteriores pendientes"}:{" "}
          {pendientes.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ", "}
              <Link to={rutaPaso(id, p.id, diagId)} className="font-semibold text-pn-navy hover:underline">{p.n}. {p.label}</Link>
            </span>
          ))}
          . Puedes seguir aquí: el orden no es obligatorio y puedes regresar a cualquier paso para editar o agregar.
        </p>
      )}

      {conDiag && diags.length > 1 && (
        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-pn-borde bg-white px-4 py-3">
          <div className="w-full space-y-1 sm:w-auto">
            <Label className="text-[12px] text-pn-sub">Diagnóstico del proyecto</Label>
            <Select value={diag?.id ?? undefined} onValueChange={elegirDiag}>
              <SelectTrigger className="h-9 w-full sm:w-[340px]" aria-label="Diagnóstico del proyecto"><SelectValue placeholder="Elige el diagnóstico" /></SelectTrigger>
              <SelectContent>
                {diags.map((d) => (
                  <SelectItem key={d.id} value={d.id}>{[d.code, d.sede_nombre, ESTADOS_DIAGNOSTICO.label(d.status)].filter(Boolean).join(" · ")}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="pb-2 text-[12px] text-pn-sub">Los pasos 3 a 6 trabajan con el diagnóstico elegido.</p>
        </div>
      )}

      {(paso === "diagnostico" || paso === "riesgos" || paso === "tratamiento") && (
        <CandadoPaso ctx={ctx} diag={diag} proyecto={proyecto} paso={paso} alCambiar={refrescar} />
      )}

      {ctx.error && <Aviso tono="rojo">{ctx.error}</Aviso>}
      {conDiag && ctx.falta15 && <Aviso>{MENSAJE_FALTA_15}</Aviso>}

      {paso === "datos" && <ProyectoDetalle incrustado alCambiar={() => void refrescarDatos()} />}

      {paso === "inmueble" && (
        <>
          {omision("inmueble")}
          <PasoInmueble proyectoId={id} inmuebles={inmuebles} sede={sedeDe(diag)} volver={rutaPaso(id, "inmueble", diagId)} />
        </>
      )}

      {paso === "diagnostico" && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-pn-texto">{pasoDe("diagnostico").n}. {pasoDe("diagnostico").label}</h3>
            {puedeAlta && (
              <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setAlta(true)}>
                <Plus className="mr-1 h-4 w-4" /> Nuevo diagnóstico
              </Button>
            )}
          </div>
          {!diagId ? (
            <Tarjeta titulo="Sin diagnóstico">
              <Vacio texto={puedeAlta
                ? "Este proyecto todavía no tiene diagnóstico. Créalo con «Nuevo diagnóstico»: queda ligado a este proyecto."
                : proyecto.status !== "activo"
                  ? "Este proyecto todavía no tiene diagnóstico. Para crearlo, el proyecto debe estar Activo (paso 1)."
                  : "Este proyecto todavía no tiene diagnóstico. Lo crean el elaborador o el consultor validador del proyecto."} />
            </Tarjeta>
          ) : (
            <ExpedienteDiagnostico key={`${diagId}-${version}`} ctx={ctx} id={diagId} omitidas={omitidas}
              pestana={esPestana(pestana) ? pestana : undefined} onPestana={cambiarPestana} alCambiar={() => void cargarDatos()}
              antesDePestanas={() => (
                <Tarjeta titulo="Partes del diagnóstico"
                  descripcion="Si una parte no aplica a este servicio, omítela con su motivo. Lo capturado se conserva y el informe dirá qué no se revisó y por qué.">
                  {bloqueoPartes && <p id={idBloqueoPartes} className="mb-1 text-[12px] text-pn-sub">{bloqueoPartes}</p>}
                  {PARTES_DIAGNOSTICO.map((c) => omision(c, `Omitir ${OMISIONES[c].label}`, true))}
                </Tarjeta>
              )} />
          )}
        </>
      )}

      {paso === "riesgos" && (
        <>
          {omision("riesgos")}
          {diagId ? <RiesgosDiagnostico key={`${diagId}-${version}`} ctx={ctx} id={diagId} /> : sinDiagnostico("El análisis de riesgos")}
        </>
      )}

      {paso === "tratamiento" && (
        <>
          {omision("tratamiento", "Omitir tratamiento")}
          {omision("seguimiento", "Omitir seguimiento")}
          {diagId
            ? <TratamientoDiagnostico key={`${diagId}-${version}`} ctx={ctx} id={diagId} omitidas={omitidas} />
            : sinDiagnostico("El plan de tratamiento")}
        </>
      )}

      {paso === "informe" && (
        <PasoInforme ctx={ctx} proyecto={proyecto} diag={diag} documentos={documentos} puedeCrear={sesion.roles.includes("admin")}
          volver={rutaPaso(id, "informe", diagId)} />
      )}

      {alta && (
        <NuevoDiagnostico ctx={ctxAlta} abierto={alta} onCerrar={() => setAlta(false)}
          onCreado={(nuevo) => {
            setAlta(false);
            setRecienCreado(nuevo);
            elegirDiag(nuevo);
            void refrescar().finally(() => setRecienCreado(null));
          }} />
      )}
    </div>
  );
}

/** Sede del diagnóstico (solo el nombre llega en el listado). */
const sedeDe = (d: DiagnosticoResumen | null): Sede | null =>
  d?.site_id && d.sede_nombre ? { id: d.site_id, study_object_id: d.study_object_id, name: d.sede_nombre, municipality: null, state: null, is_primary: false } : null;
