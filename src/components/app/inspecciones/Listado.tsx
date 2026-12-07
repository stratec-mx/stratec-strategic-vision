// Listado de diagnósticos visibles, con filtros, indicadores y alta.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ContextoMdesr } from "@/components/app/mdesr/useContextoMdesr";
import { Aviso, BotonSecundario, Cargando, Dato, EstadoDiagnosticoBadge } from "@/components/app/mdesr/ui";
import {
  ESTADOS_DIAGNOSTICO, GIROS, MENSAJE_FALTA_10, MENSAJE_FALTA_15, MENSAJE_SIN_EXTRAS, MODULOS_INTEGRALES, fechaCorta,
  normalizarTexto, type DiagnosticoResumen,
} from "@/lib/mdesr";
import { Campo, Encabezados, ListaSimple, celda, fila } from "./comun";
import { NuevoDiagnostico, proyectosParaAlta } from "./NuevoDiagnostico";

const EN_REVISION = ["enviado", "en_revision", "revisado"];
const CERRADOS = ["cerrado", "rechazado"];

const campo = (d: DiagnosticoResumen) => {
  if (!d.fieldwork_start && !d.fieldwork_end) return "Sin fechas";
  if (d.fieldwork_start && d.fieldwork_end && d.fieldwork_start !== d.fieldwork_end) {
    return `${fechaCorta(d.fieldwork_start)} – ${fechaCorta(d.fieldwork_end)}`;
  }
  return fechaCorta(d.fieldwork_start ?? d.fieldwork_end);
};

export function Listado({ ctx, onElegir }: { ctx: ContextoMdesr; onElegir: (id: string) => void }) {
  const { proyectos, diagnosticos, extras, falta10, falta15, cargando, error, recargar } = ctx;
  const [proyecto, setProyecto] = useState<string | null>(null);
  const [estado, setEstado] = useState<string | null>("abiertos");
  const [texto, setTexto] = useState("");
  const [alta, setAlta] = useState(false);

  const paraAlta = proyectosParaAlta(ctx);
  const proyectoDe = (id: string) => proyectos.find((p) => p.id === id);

  const visibles = useMemo(() => {
    const t = normalizarTexto(texto);
    return diagnosticos.filter((d) => {
      if (proyecto && d.project_id !== proyecto) return false;
      if (estado === "abiertos" && CERRADOS.includes(d.status)) return false;
      if (estado && estado !== "abiertos" && estado !== "todos" && d.status !== estado) return false;
      if (!t) return true;
      const p = proyectos.find((x) => x.id === d.project_id);
      return normalizarTexto([d.code, p?.code, p?.name, p?.client_name, d.sede_nombre].filter(Boolean).join(" ")).includes(t);
    });
  }, [diagnosticos, proyectos, proyecto, estado, texto]);

  const abiertos = diagnosticos.filter((d) => !CERRADOS.includes(d.status));
  const vacioTexto = () => {
    if (!proyectos.length) return null;
    if (!diagnosticos.length) {
      return paraAlta.length && !falta15
        ? "Todavía no hay diagnósticos. Crea el primero con «Nuevo diagnóstico»."
        : "Todavía no hay diagnósticos que puedas ver.";
    }
    return "Ningún diagnóstico coincide con los filtros.";
  };

  return (
    <div>
      <PageHeader
        title="Inspecciones y diagnósticos"
        description="Diagnóstico Integral de Seguridad: ficha técnica, cuestionario del tronco común y de los módulos, contexto PESTEL, amenazas, hallazgos, percepción, evidencias y flujo de revisión. Solo ves los diagnósticos de los proyectos a los que estás asignado (el Administrador ve todos; con la revisión por cliente activada, el Consultor también ve los de los clientes que el Administrador le asigna)."
        actions={
          <>
            <BotonSecundario onClick={() => void recargar()} disabled={cargando}>
              <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar
            </BotonSecundario>
            {!falta10 && !falta15 && paraAlta.length > 0 && (
              <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setAlta(true)}>
                <Plus className="mr-1 h-4 w-4" /> Nuevo diagnóstico
              </Button>
            )}
          </>
        }
      />

      {falta10 && <Aviso>{MENSAJE_FALTA_10}</Aviso>}
      {falta15 && <Aviso>{MENSAJE_FALTA_15}</Aviso>}
      {error && <Aviso tono="rojo">{error}</Aviso>}
      {!falta10 && !cargando && !error && !extras.columnas && <Aviso>{MENSAJE_SIN_EXTRAS}</Aviso>}

      {!falta10 && !cargando && !error && proyectos.length === 0 && (
        <Aviso>
          Primero crea un proyecto en <Link to="/app/proyectos" className="font-semibold underline">Proyectos</Link> y
          asígnate como elaborador o consultor validador. Los diagnósticos cuelgan de un proyecto activo.
        </Aviso>
      )}
      {!falta10 && !falta15 && !cargando && !error && proyectos.length > 0 && paraAlta.length === 0 && (
        <p className="mb-4 text-[13px] text-pn-sub">
          Para crear un diagnóstico necesitas un proyecto en estado Activo donde estés asignado como elaborador o consultor validador.
        </p>
      )}

      {!falta10 && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Dato titulo="Abiertos">{abiertos.length}</Dato>
          <Dato titulo="En borrador">{diagnosticos.filter((d) => d.status === "borrador").length}</Dato>
          <Dato titulo="En revisión">{diagnosticos.filter((d) => EN_REVISION.includes(d.status)).length}</Dato>
          <Dato titulo="Aprobados">{diagnosticos.filter((d) => d.status === "aprobado").length}</Dato>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-pn-borde bg-white px-4 py-3">
        <Campo etiqueta="Proyecto" className="min-w-[220px]">
          <ListaSimple etiqueta="Filtrar por proyecto" valor={proyecto} onCambio={setProyecto} vacio="Todos los proyectos"
            opciones={proyectos.map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` }))} className="h-9 w-[260px]" />
        </Campo>
        <Campo etiqueta="Estado">
          <ListaSimple etiqueta="Filtrar por estado" valor={estado} onCambio={(v) => setEstado(v ?? "todos")} className="h-9 w-44"
            opciones={[{ id: "abiertos", label: "Abiertos" }, { id: "todos", label: "Todos" }, ...ESTADOS_DIAGNOSTICO]} />
        </Campo>
        <Campo id="buscar-diag" etiqueta="Buscar" className="min-w-[200px] flex-1">
          <Input id="buscar-diag" className="h-9" placeholder="Folio, proyecto, cliente o sede" value={texto}
            onChange={(e) => setTexto(e.target.value)} />
        </Campo>
      </div>

      <div className="overflow-x-auto rounded-lg border border-pn-borde bg-white">
        <table className="w-full text-[13px]">
          <Encabezados titulos={["Folio", "Proyecto / cliente", "Sede", "Giro", "Módulos", "Trabajo de campo", "Hallazgos", "Estado"]} />
          <tbody>
            {cargando && <tr><td colSpan={8}><Cargando /></td></tr>}
            {!cargando && visibles.length === 0 && vacioTexto() && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-pn-sub">{vacioTexto()}</td></tr>
            )}
            {!cargando && visibles.map((d) => {
              const p = proyectoDe(d.project_id);
              const perfil = d.integral_profile;
              return (
                <tr key={d.id} className={`${fila} cursor-pointer hover:bg-pn-calido/60`} onClick={() => onElegir(d.id)}>
                  <td className={celda}>
                    <button type="button" className="font-mono font-semibold text-pn-texto hover:underline"
                      onClick={(e) => { e.stopPropagation(); onElegir(d.id); }}>{d.code}</button>
                    <div className="text-[11px] text-pn-sub">
                      {d.kind === "rediagnostico" ? "Rediagnóstico" : d.kind === "seguimiento" ? "Seguimiento" : "Inicial"}
                      {d.revision_no > 1 ? ` · versión ${d.revision_no}` : ""}
                    </div>
                  </td>
                  <td className={celda}>
                    <div className="text-pn-texto">{p ? `${p.code} · ${p.name}` : "Proyecto"}</div>
                    <div className="text-[11px] text-pn-sub">{p?.client_name ?? ""}</div>
                  </td>
                  <td className={celda}>{d.sede_nombre ?? <span className="text-pn-sub">—</span>}</td>
                  <td className={celda}>{perfil?.giro ? GIROS.label(perfil.giro) : <span className="text-pn-sub">—</span>}</td>
                  <td className={`${celda} max-w-[220px] text-[12px]`}>
                    {perfil?.modulos?.length
                      ? perfil.modulos.map((m) => MODULOS_INTEGRALES.label(m)).join(", ")
                      : <span className="text-pn-sub">{Array.isArray(perfil?.modulos) ? "Solo tronco común" : "—"}</span>}
                  </td>
                  <td className={`${celda} whitespace-nowrap`}>{campo(d)}</td>
                  <td className={`${celda} tnum`}>{d.hallazgos}</td>
                  <td className={celda}><EstadoDiagnosticoBadge status={d.status} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {alta && (
        <NuevoDiagnostico ctx={ctx} abierto={alta} onCerrar={() => setAlta(false)}
          onCreado={(id) => { setAlta(false); void recargar(); onElegir(id); }} />
      )}
    </div>
  );
}
