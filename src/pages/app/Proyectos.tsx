// Proyectos M-DESR: cada servicio contratado con su etapa, responsable, avance
// y fecha de entrega. Tablas del script 10 (projects, project_phases,
// project_members, project_log_entries, vista mdesr_project_overview); ayudas
// del 13 (nombres del equipo, folio y fases para el admin) y del 16 (el
// Consultor ve los proyectos, su contenido y el cliente de los clientes que
// el Administrador le asigna —todos, mientras sea el único Consultor— y
// gestiona sus fases; responsable por fase). La RLS decide qué proyectos ve
// cada quien: el admin todos; el Consultor, según el 16; los demás, los
// asignados. El panel no repite la regla: muestra lo que la base devuelve.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2, Pencil, Plus, RefreshCw, UserMinus, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { useUsuariosConRol } from "@/components/app/Responsable";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { motivoValido } from "@/lib/responsables";
import {
  CLIENTE_NO_VISIBLE, COLUMNAS_FASE, COLUMNAS_FASE_16, COLUMNAS_PROYECTO, ESTADOS, ESTADOS_FASE, FASES, FILTROS_INICIALES, FUNCIONES, MENSAJE_FALTA_10, MODULOS_SECTOR,
  aFila, avance, entregaVencida, errorProyecto, etiquetaEstado, etiquetaEstadoFase, etiquetaFuncion, etiquetaSector,
  faltaColumna, faltaObjeto, fechaCorta, fechaDeMomento, filtrar, folioSugerido, funcionesDe, nombreFase, personasDe,
  alcanceProyectos, eligeCualquierResponsable, puedeAsignar, puedeCrear, puedeEditar, puedeLeerContenido, puedeMarcarFases, validar,
  type Fase, type Filtros, type Formulario, type Miembro, type Proyecto, type Sesion,
} from "@/lib/proyectos";

// Tablas del script 10; aún no están en los tipos generados.
const sb = supabase as unknown as SupabaseClient;
const NADIE = "__nadie__";

type Fila = Proyecto & { cliente: string };
type Nota = { id: number; entry_type: string; occurred_at: string; summary: string; author_id: string };

const COLOR_ESTADO: Record<string, string> = {
  propuesta: "#5E646E", activo: "#287A59", suspendido: "#B7791F", cerrado: "#0B1F3A", cancelado: "#B42318",
};
const EstadoBadge = ({ status }: { status: string }) => {
  const color = COLOR_ESTADO[status] ?? "#667085";
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full border px-[9px] py-0.5 text-xs font-medium" style={{ color, borderColor: color }}>
      {etiquetaEstado(status)}
    </span>
  );
};

const Barra = ({ pct }: { pct: number }) => (
  <div className="flex items-center gap-2">
    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-pn-calido" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance">
      <div className="h-full bg-pn-navy" style={{ width: `${pct}%` }} />
    </div>
    <span className="tnum text-[12px] text-pn-sub">{pct}%</span>
  </div>
);

const Dato = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <div className="rounded-lg border border-pn-borde bg-white px-4 py-3">
    <div className="text-[12px] text-pn-sub">{titulo}</div>
    <div className="mt-0.5 text-[14px] font-medium text-pn-texto">{children}</div>
  </div>
);

const Aviso = ({ children }: { children: ReactNode }) => (
  <div role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">{children}</div>
);

const BotonSecundario = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" {...p}
    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-pn-borde bg-white px-3.5 text-[13px] font-medium text-pn-texto hover:bg-pn-calido disabled:opacity-50">
    {children}
  </button>
);

/** Carga proyectos, clientes visibles, fases, equipo y nombres. */
function useProyectos() {
  const [proyectos, setProyectos] = useState<Fila[]>([]);
  const [fases, setFases] = useState<Fase[]>([]);
  const [miembros, setMiembros] = useState<Miembro[]>([]);
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const [hay13, setHay13] = useState(true);
  const [hay16, setHay16] = useState(false);
  const [falta10, setFalta10] = useState(false);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    setCargando(true);
    const [p, o, f, m, g] = await Promise.all([
      sb.from("projects").select(COLUMNAS_PROYECTO).order("created_at", { ascending: false }),
      sb.from("mdesr_project_overview").select("id, client_name"),
      sb.from("project_phases").select(COLUMNAS_FASE_16),
      sb.from("project_members").select("id, project_id, user_id, project_function, assigned_at, reason").is("removed_at", null),
      sb.rpc("mdesr_project_people"),
    ]);
    if (faltaObjeto(p.error)) {
      setFalta10(true);
      setProyectos([]);
      setCargando(false);
      return;
    }
    setFalta10(false);
    const clientes = new Map(((o.data ?? []) as { id: string; client_name: string }[]).map((x) => [x.id, x.client_name]));
    // Si la vista no trae el cliente de un proyecto (no debería pasar), se dice.
    setProyectos(((p.data ?? []) as Proyecto[]).map((x) => ({ ...x, cliente: clientes.get(x.id) ?? CLIENTE_NO_VISIBLE })));
    // Sin el script 16 no existe assigned_to: se leen las fases sin él.
    let filasFase = f.data as Fase[] | null;
    const con16 = !f.error;
    if (faltaColumna(f.error)) {
      const r = await sb.from("project_phases").select(COLUMNAS_FASE);
      filasFase = r.data as Fase[] | null;
    }
    setHay16(con16);
    setFases(filasFase ?? []);
    setMiembros((m.data ?? []) as Miembro[]);
    // Nombres: función del 13; sin ella, lo que deje leer profiles (el admin, todos).
    let personas = (g.data ?? []) as { user_id: string; full_name: string }[];
    setHay13(!faltaObjeto(g.error));
    if (g.error) {
      const r = await sb.from("profiles").select("id, full_name, email");
      personas = ((r.data ?? []) as { id: string; full_name: string | null; email: string | null }[])
        .map((x) => ({ user_id: x.id, full_name: x.full_name?.trim() || x.email || "Usuario sin nombre" }));
    }
    setNombres(Object.fromEntries(personas.map((x) => [x.user_id, x.full_name])));
    setCargando(false);
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);
  return { proyectos, fases, miembros, nombres, hay13, hay16, falta10, cargando, cargar };
}

const nombreDe = (id: string | null | undefined, nombres: Record<string, string>) =>
  !id ? "Sin asignar" : nombres[id] ?? "Sin acceso al nombre";

// ═══ Listado ════════════════════════════════════════════════════════════════
export default function Proyectos() {
  const { roles, hasCapability, user } = useAuth();
  const sesion: Sesion = { roles, hasCapability };
  const navigate = useNavigate();
  const datos = useProyectos();
  const { proyectos, fases, miembros, nombres, hay16, falta10, cargando, cargar } = datos;
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIALES);
  const [alta, setAlta] = useState(false);

  const visibles = useMemo(() => filtrar(proyectos, filtros), [proyectos, filtros]);
  const fasesDe = (id: string) => fases.filter((f) => f.project_id === id);
  const validadorDe = (id: string) => miembros.find((m) => m.project_id === id && m.project_function === "consultor_validador")?.user_id;
  const abiertos = proyectos.filter((p) => ["propuesta", "activo", "suspendido"].includes(p.status) && !p.is_demo);
  const vencidos = abiertos.filter((p) => entregaVencida(p)).length;
  // Con el 16, el Consultor lee los clientes que revisa (C-1) aunque no tenga
  // el módulo Clientes: aquí los ve, solo de lectura.
  const verClientes = hay16 && !falta10 && roles.includes("consultant") && !roles.includes("admin");

  return (
    <div>
      <PageHeader
        title="Proyectos"
        description={`Cada servicio contratado con su etapa en la metodología M-DESR, el responsable, el avance de las 8 fases y la fecha de entrega. ${alcanceProyectos(sesion, hay16)}`}
        actions={
          <>
            <BotonSecundario onClick={() => void cargar()} disabled={cargando}>
              <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar
            </BotonSecundario>
            {puedeCrear(sesion) && !falta10 && (
              <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setAlta(true)}>
                <Plus className="mr-1 h-4 w-4" /> Nuevo proyecto
              </Button>
            )}
          </>
        }
      />

      {falta10 && <Aviso>{MENSAJE_FALTA_10}</Aviso>}

      {!falta10 && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Dato titulo="Abiertos">{abiertos.length}</Dato>
          <Dato titulo="Activos">{abiertos.filter((p) => p.status === "activo").length}</Dato>
          <Dato titulo="Entrega vencida">{vencidos}</Dato>
          <Dato titulo="Cerrados">{proyectos.filter((p) => p.status === "cerrado" && !p.is_demo).length}</Dato>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-pn-borde bg-white px-4 py-3">
        <div className="space-y-1">
          <Label className="text-[12px] text-pn-sub">Estado</Label>
          <Select value={filtros.estado} onValueChange={(v) => setFiltros({ ...filtros, estado: v as Filtros["estado"] })}>
            <SelectTrigger className="h-9 w-40" aria-label="Estado"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="abiertos">Abiertos</SelectItem>
              <SelectItem value="todos">Todos</SelectItem>
              {ESTADOS.map((e) => <SelectItem key={e.id} value={e.id}>{e.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-[200px] flex-1 space-y-1">
          <Label htmlFor="buscar-proy" className="text-[12px] text-pn-sub">Buscar</Label>
          <Input id="buscar-proy" className="h-9" placeholder="Folio, nombre o cliente" value={filtros.texto}
            onChange={(e) => setFiltros({ ...filtros, texto: e.target.value })} />
        </div>
        <label className="flex h-9 items-center gap-2 text-[13px] text-pn-texto">
          <Checkbox checked={filtros.demo} onCheckedChange={(v) => setFiltros({ ...filtros, demo: !!v })} aria-label="Incluir demostraciones" />
          Incluir demostraciones
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-pn-borde bg-white">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[12px] text-pn-sub">
              {["Proyecto", "Cliente", "Etapa", "Responsable", "Avance", "Entrega", "Estado"].map((t) => (
                <th key={t} className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cargando && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-pn-sub"><Loader2 className="mx-auto h-5 w-5 animate-spin" aria-label="Cargando" /></td></tr>
            )}
            {!cargando && visibles.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-pn-sub">
                {proyectos.length ? "Ningún proyecto coincide con los filtros." : "Todavía no hay proyectos que puedas ver."}
              </td></tr>
            )}
            {!cargando && visibles.map((p) => {
              const validador = validadorDe(p.id);
              const vencida = entregaVencida(p);
              return (
                <tr key={p.id} className="cursor-pointer border-b border-pn-borde last:border-0 hover:bg-pn-calido/60"
                  onClick={() => navigate(`/app/proyectos/${p.id}`)}>
                  <td className="px-3 py-2.5">
                    <Link to={`/app/proyectos/${p.id}`} className="font-medium text-pn-texto hover:underline" onClick={(e) => e.stopPropagation()}>{p.name}</Link>
                    <div className="font-mono text-[11px] text-pn-sub">{p.code}{p.is_demo ? " · demostración" : ""}</div>
                  </td>
                  <td className="px-3 py-2.5 text-pn-texto">{p.cliente}</td>
                  <td className="px-3 py-2.5">
                    <div className="text-pn-texto">{p.current_phase}. {nombreFase(p.current_phase)}</div>
                    <div className="text-[11px] text-pn-sub">{etiquetaSector(p.sector_module)}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="text-pn-texto">{nombreDe(p.owner_id, nombres)}</div>
                    {validador && validador !== p.owner_id && (
                      <div className="text-[11px] text-pn-sub">Valida: {nombreDe(validador, nombres)}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5"><Barra pct={avance(fasesDe(p.id))} /></td>
                  <td className={`px-3 py-2.5 ${vencida ? "font-medium text-red-700" : "text-pn-texto"}`}>
                    {fechaCorta(p.target_end_date)}{vencida && <div className="text-[11px]">Vencida</div>}
                  </td>
                  <td className="px-3 py-2.5"><EstadoBadge status={p.status} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {verClientes && (
        <ClientesDelConsultor proyectos={proyectos}
          onVerProyectos={(nombre) => setFiltros({ ...filtros, estado: "todos", texto: nombre })} />
      )}

      {alta && (
        <FormularioProyecto
          abierto={alta} onCerrar={() => setAlta(false)} sesion={sesion} usuarioId={user?.id} hay16={hay16}
          codigos={proyectos.map((p) => p.code)} nombres={nombres}
          onGuardado={(id) => { setAlta(false); navigate(`/app/proyectos/${id}`); }}
        />
      )}
    </div>
  );
}

// ═══ Clientes que revisa el Consultor (solo lectura, con el 16) ═════════════
type ClienteLectura = { id: string; name: string; industry: string | null; status: string };

function ClientesDelConsultor({ proyectos, onVerProyectos }: { proyectos: Fila[]; onVerProyectos: (nombre: string) => void }) {
  const [clientes, setClientes] = useState<ClienteLectura[] | null>(null);
  useEffect(() => {
    let vigente = true;
    (async () => {
      const { data } = await sb.from("clients").select("id, name, industry, status").order("name");
      if (vigente) setClientes((data ?? []) as ClienteLectura[]);
    })();
    return () => { vigente = false; };
  }, []);
  const cuantos = (id: string) => proyectos.filter((p) => p.client_id === id).length;

  return (
    <section aria-labelledby="clientes-consultor" className="mt-6">
      <h2 id="clientes-consultor" className="text-[15px] font-semibold text-pn-texto">Clientes que revisas</h2>
      <p className="mb-3 mt-0.5 text-[12px] text-pn-sub">
        Solo de lectura. Son los clientes que el Administrador te asignó (Clientes → Personas asignadas, papel Consultor); mientras seas el único Consultor registrado, aparecen todos.
      </p>
      <div className="overflow-x-auto rounded-lg border border-pn-borde bg-white">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-[12px] text-pn-sub">
              {["Cliente", "Sector", "Estado", "Proyectos"].map((t) => (
                <th key={t} className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {clientes === null && (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-pn-sub"><Loader2 className="mx-auto h-5 w-5 animate-spin" aria-label="Cargando clientes" /></td></tr>
            )}
            {clientes?.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-pn-sub">Todavía no tienes clientes asignados.</td></tr>
            )}
            {clientes?.map((c) => {
              const n = cuantos(c.id);
              return (
                <tr key={c.id} className="border-b border-pn-borde last:border-0">
                  <td className="px-3 py-2.5 font-medium text-pn-texto">{c.name}</td>
                  <td className="px-3 py-2.5 text-pn-texto">{c.industry || "—"}</td>
                  <td className="px-3 py-2.5"><StatusBadge status={c.status} /></td>
                  <td className="px-3 py-2.5">
                    {n === 0 ? <span className="text-pn-sub">Sin proyectos</span> : (
                      <button type="button" className="text-pn-texto underline-offset-2 hover:underline" onClick={() => onVerProyectos(c.name)}>
                        {n === 1 ? "1 proyecto" : `${n} proyectos`}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ═══ Formulario de alta y edición ═══════════════════════════════════════════
function FormularioProyecto({
  abierto, onCerrar, onGuardado, sesion, usuarioId, codigos, nombres, proyecto, hay16 = false,
}: {
  abierto: boolean;
  onCerrar: () => void;
  onGuardado: (id: string) => void;
  sesion: Sesion;
  usuarioId: string | undefined;
  codigos: string[];
  nombres: Record<string, string>;
  proyecto?: Proyecto;
  hay16?: boolean;
}) {
  const { toast } = useToast();
  const esAdmin = sesion.roles.includes("admin");
  const asigna = puedeAsignar(sesion);
  const usuariosAdmin = useUsuariosConRol(esAdmin && asigna);
  const personas = esAdmin
    ? usuariosAdmin.map((u) => ({ id: u.id, nombre: u.nombre }))
    : Object.entries(nombres).map(([id, nombre]) => ({ id, nombre }));
  const [clientes, setClientes] = useState<{ id: string; name: string }[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [f, setF] = useState<Formulario>(() => proyecto ? {
    code: proyecto.code, name: proyecto.name, client_id: proyecto.client_id, sector_module: proyecto.sector_module,
    status: proyecto.status, current_phase: proyecto.current_phase, start_date: proyecto.start_date ?? "",
    target_end_date: proyecto.target_end_date ?? "", objective: proyecto.objective ?? "", scope: proyecto.scope ?? "",
    owner_id: proyecto.owner_id, requires_independence: proyecto.requires_independence, is_demo: proyecto.is_demo,
  } : {
    code: "", name: "", client_id: "", sector_module: "", status: "propuesta", current_phase: 1, start_date: "",
    target_end_date: "", objective: "", scope: "", owner_id: usuarioId ?? null, requires_independence: true, is_demo: false,
  });
  const cambiar = <K extends keyof Formulario>(k: K, v: Formulario[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    let vigente = true;
    (async () => {
      const c = await sb.from("clients").select("id, name").order("name");
      if (vigente) setClientes((c.data ?? []) as { id: string; name: string }[]);
      if (proyecto) return;
      const r = await sb.rpc("mdesr_next_project_code");
      const folio = !r.error && typeof r.data === "string" ? r.data : folioSugerido(codigos);
      if (vigente) setF((x) => (x.code ? x : { ...x, code: folio }));
    })();
    return () => { vigente = false; };
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const problema = validar(f);
    if (problema) { toast({ title: problema, variant: "destructive" }); return; }
    setGuardando(true);
    const fila = aFila(f);
    if (!asigna) fila.owner_id = proyecto ? proyecto.owner_id : usuarioId ?? null;
    if (proyecto) {
      const { is_demo: _demo, ...cambios } = fila;
      const { data, error } = await sb.from("projects").update(cambios).eq("id", proyecto.id).select("id");
      setGuardando(false);
      if (error || !data?.length) { toast({ title: errorProyecto(error ?? { code: "42501" }, "No se pudo guardar el proyecto"), variant: "destructive" }); return; }
      toast({ title: "Proyecto actualizado" });
      onGuardado(proyecto.id);
    } else {
      // Sin .select(): el Consultor todavía no es miembro cuando PostgREST
      // revisaría la lectura de la fila nueva (lo agrega un trigger al final).
      const id = crypto.randomUUID();
      const { error } = await sb.from("projects").insert({ id, ...fila });
      setGuardando(false);
      if (error) { toast({ title: errorProyecto(error, "No se pudo dar de alta el proyecto"), variant: "destructive" }); return; }
      toast({ title: `Proyecto ${fila.code} dado de alta` });
      onGuardado(id);
    }
  };

  const clienteConocido = !f.client_id || clientes.some((c) => c.id === f.client_id);
  return (
    <Sheet open={abierto} onOpenChange={(v) => { if (!v) onCerrar(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-[17px] text-pn-texto">{proyecto ? `Editar ${proyecto.code}` : "Nuevo proyecto"}</SheetTitle>
          <SheetDescription className="text-[13px] text-pn-sub">
            {proyecto ? "Los cambios quedan en la auditoría del proyecto." : "Al darlo de alta se crean sus 8 fases. Si lo das de alta como Consultor, quedas como consultor validador."}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={guardar} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="p-code" className="text-[12px] text-pn-sub">Folio</Label>
              <Input id="p-code" value={f.code} onChange={(e) => cambiar("code", e.target.value.toUpperCase())} className="h-9 font-mono" />
            </div>
            <div className="space-y-1">
              <Label className="text-[12px] text-pn-sub">Estado</Label>
              <Select value={f.status} onValueChange={(v) => cambiar("status", v)}>
                <SelectTrigger className="h-9" aria-label="Estado del proyecto"><SelectValue /></SelectTrigger>
                <SelectContent>{ESTADOS.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="p-name" className="text-[12px] text-pn-sub">Nombre del proyecto</Label>
            <Input id="p-name" value={f.name} onChange={(e) => cambiar("name", e.target.value)} className="h-9" maxLength={150} />
          </div>
          <div className="space-y-1">
            <Label className="text-[12px] text-pn-sub">Cliente</Label>
            <Select value={f.client_id || undefined} onValueChange={(v) => cambiar("client_id", v)}>
              <SelectTrigger className="h-9" aria-label="Cliente"><SelectValue placeholder="Elige el cliente" /></SelectTrigger>
              <SelectContent>
                {!clienteConocido && <SelectItem value={f.client_id}>{proyecto ? "Cliente actual" : "—"}</SelectItem>}
                {clientes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {!proyecto && hay16 && sesion.roles.includes("consultant") && !esAdmin && (
              <p className="text-[12px] text-pn-sub">{clientes.length === 0 ? "No ves ningún cliente. " : ""}Como Consultor ves los clientes que el Administrador te asigna (mientras seas el único Consultor, todos). Si falta uno, pide al Administrador que te lo asigne (Clientes → Personas asignadas, papel Consultor).</p>
            )}
            {!proyecto && !hay16 && clientes.length === 0 && sesion.roles.includes("consultant") && !esAdmin && (
              <p className="text-[12px] text-pn-sub">No ves ningún cliente. El Consultor solo ve los clientes de sus proyectos: pide al Administrador que dé de alta el proyecto o te asigne uno.</p>
            )}
            {!proyecto && clientes.length === 0 && (!sesion.roles.includes("consultant") || esAdmin) && (
              <p className="text-[12px] text-pn-sub">No ves ningún cliente. Da de alta el cliente en Clientes antes de crear su proyecto.</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-[12px] text-pn-sub">Módulo sectorial</Label>
              <Select value={f.sector_module || undefined} onValueChange={(v) => cambiar("sector_module", v)}>
                <SelectTrigger className="h-9" aria-label="Módulo sectorial"><SelectValue placeholder="Elige" /></SelectTrigger>
                <SelectContent>{MODULOS_SECTOR.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[12px] text-pn-sub">Fase actual</Label>
              <Select value={String(f.current_phase)} onValueChange={(v) => cambiar("current_phase", Number(v))}>
                <SelectTrigger className="h-9" aria-label="Fase actual"><SelectValue /></SelectTrigger>
                <SelectContent>{FASES.map((n, i) => <SelectItem key={n} value={String(i + 1)}>{i + 1}. {n}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="p-inicio" className="text-[12px] text-pn-sub">Inicio</Label>
              <Input id="p-inicio" type="date" value={f.start_date} onChange={(e) => cambiar("start_date", e.target.value)} className="h-9" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-entrega" className="text-[12px] text-pn-sub">Fecha de entrega</Label>
              <Input id="p-entrega" type="date" value={f.target_end_date} onChange={(e) => cambiar("target_end_date", e.target.value)} className="h-9" />
            </div>
          </div>
          {asigna && (
            <div className="space-y-1">
              <Label className="text-[12px] text-pn-sub">Responsable</Label>
              <Select value={f.owner_id ?? NADIE} onValueChange={(v) => cambiar("owner_id", v === NADIE ? null : v)}>
                <SelectTrigger className="h-9" aria-label="Responsable"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NADIE}>Sin asignar</SelectItem>
                  {f.owner_id && !personas.some((u) => u.id === f.owner_id) && <SelectItem value={f.owner_id}>{nombreDe(f.owner_id, nombres)}</SelectItem>}
                  {personas.map((u) => <SelectItem key={u.id} value={u.id}>{u.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="p-obj" className="text-[12px] text-pn-sub">Objetivo</Label>
            <Textarea id="p-obj" value={f.objective} onChange={(e) => cambiar("objective", e.target.value)} rows={2} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="p-alcance" className="text-[12px] text-pn-sub">Alcance acordado (interno)</Label>
            <Textarea id="p-alcance" value={f.scope} onChange={(e) => cambiar("scope", e.target.value)} rows={3} />
          </div>
          <label className="flex items-start gap-2 text-[13px] text-pn-texto">
            <Checkbox className="mt-0.5" checked={f.requires_independence} onCheckedChange={(v) => cambiar("requires_independence", !!v)} />
            Revisor y aprobador deben ser personas distintas
          </label>
          {!proyecto && (
            <label className="flex items-start gap-2 text-[13px] text-pn-texto">
              <Checkbox className="mt-0.5" checked={f.is_demo} onCheckedChange={(v) => cambiar("is_demo", !!v)} />
              Proyecto de demostración (datos ficticios; nunca se mezcla con clientes reales)
            </label>
          )}
          <Button type="submit" disabled={guardando} className="h-10 w-full bg-pn-navy text-[13px] hover:bg-pn-navy/90">
            {guardando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}{proyecto ? "Guardar cambios" : "Dar de alta"}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

// ═══ Detalle ════════════════════════════════════════════════════════════════
type Pendiente =
  | { tipo: "no_aplica"; fase: number }
  | { tipo: "baja"; miembro: Miembro };

/**
 * Detalle del proyecto: datos, fases M-DESR, equipo y bitácora. Es el paso 1
 * del proyecto por pasos (incrustado: sin encabezado propio, porque la página
 * de pasos ya lo pone). alCambiar avisa cuando cambian el proyecto, sus fases o su equipo.
 */
export function ProyectoDetalle({ incrustado = false, alCambiar }: { incrustado?: boolean; alCambiar?: () => void } = {}) {
  const { id = "" } = useParams();
  const { roles, hasCapability, user } = useAuth();
  const sesion: Sesion = { roles, hasCapability };
  const { toast } = useToast();
  const { proyectos, fases, miembros, nombres, hay13, hay16, falta10, cargando, cargar } = useProyectos();
  const [editar, setEditar] = useState(false);
  const [bitacora, setBitacora] = useState<Nota[]>([]);
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [nuevo, setNuevo] = useState({ user_id: "", funcion: "elaborador", motivo: "" });
  const [nota, setNota] = useState("");
  const esAdmin = roles.includes("admin");
  const asigna = puedeAsignar(sesion);
  const usuariosAdmin = useUsuariosConRol(esAdmin && asigna);

  const proyecto = proyectos.find((p) => p.id === id);
  const susFases = fases.filter((f) => f.project_id === id).sort((a, b) => a.phase - b.phase);
  const equipo = miembros.filter((m) => m.project_id === id);
  const misFunciones = funcionesDe(miembros, id, user?.id);
  const marcaFases = puedeMarcarFases(sesion, misFunciones, hay13, hay16);
  const veContenido = puedeLeerContenido(sesion, misFunciones, hay16);

  const cargarBitacora = useCallback(async () => {
    const { data } = await sb.from("project_log_entries").select("id, entry_type, occurred_at, summary, author_id")
      .eq("project_id", id).order("occurred_at", { ascending: false }).limit(50);
    setBitacora((data ?? []) as Nota[]);
  }, [id]);
  useEffect(() => { void cargarBitacora(); }, [cargarBitacora]);

  const recargar = async () => { await cargar(); await cargarBitacora(); };

  // La página de pasos recalcula el estado de cada paso (y los permisos) cuando
  // cambian el proyecto, sus fases o su equipo. La primera carga no cuenta.
  const avisar = useRef(alCambiar);
  avisar.current = alCambiar;
  const primeraCarga = useRef(true);
  useEffect(() => {
    if (cargando) return;
    if (primeraCarga.current) { primeraCarga.current = false; return; }
    avisar.current?.();
  }, [proyectos, fases, miembros, cargando]);

  const asignarFase = async (fase: number, persona: string | null) => {
    const { data, error } = await sb.from("project_phases").update({ assigned_to: persona })
      .eq("project_id", id).eq("phase", fase).select("phase");
    if (error || !data?.length) { toast({ title: errorProyecto(error ?? { code: "42501" }, "No se pudo cambiar el responsable"), variant: "destructive" }); return; }
    toast({ title: `Fase ${fase}: ${persona ? `responsable ${nombreDe(persona, nombres)}` : "sin responsable"}` });
    await cargar();
  };

  const cambiarFase = async (fase: number, status: string, notas?: string) => {
    const actual = susFases.find((f) => f.phase === fase);
    const ahora = new Date().toISOString();
    const cambios: Record<string, unknown> = { status };
    if (status === "en_curso" && !actual?.started_at) cambios.started_at = ahora;
    if (status === "completada") { cambios.completed_at = ahora; cambios.completed_by = user?.id ?? null; }
    else { cambios.completed_at = null; cambios.completed_by = null; }
    if (notas !== undefined) cambios.notes = notas;
    const { data, error } = await sb.from("project_phases").update(cambios).eq("project_id", id).eq("phase", fase).select("phase");
    if (error || !data?.length) { toast({ title: errorProyecto(error ?? { code: "42501" }, "No se pudo cambiar la fase"), variant: "destructive" }); return false; }
    toast({ title: `Fase ${fase}: ${etiquetaEstadoFase(status)}` });
    await cargar();
    return true;
  };

  const confirmar = async () => {
    if (!pendiente) return;
    if (!motivoValido(motivo)) { toast({ title: "Escribe el motivo (al menos 5 letras).", variant: "destructive" }); return; }
    setOcupado(true);
    if (pendiente.tipo === "no_aplica") {
      const ok = await cambiarFase(pendiente.fase, "no_aplica", motivo.trim());
      setOcupado(false);
      if (ok) setPendiente(null);
      return;
    }
    const m = pendiente.miembro;
    const { error } = await sb.rpc("mdesr_unassign_member", { _project: id, _user: m.user_id, _function: m.project_function, _reason: motivo.trim() });
    setOcupado(false);
    if (error) { toast({ title: errorProyecto(error, "No se pudo dar de baja"), variant: "destructive" }); return; }
    toast({ title: "Asignación dada de baja" });
    setPendiente(null);
    await recargar();
  };

  const asignar = async () => {
    if (!nuevo.user_id) { toast({ title: "Elige a la persona.", variant: "destructive" }); return; }
    if (!motivoValido(nuevo.motivo)) { toast({ title: "Escribe el motivo (al menos 5 letras).", variant: "destructive" }); return; }
    setOcupado(true);
    const { error } = await sb.rpc("mdesr_assign_member", { _project: id, _user: nuevo.user_id, _function: nuevo.funcion, _reason: nuevo.motivo.trim() });
    setOcupado(false);
    if (error) { toast({ title: errorProyecto(error, "No se pudo asignar"), variant: "destructive" }); return; }
    toast({ title: "Persona asignada" });
    setNuevo({ user_id: "", funcion: "elaborador", motivo: "" });
    await recargar();
  };

  const agregarNota = async () => {
    if (nota.trim().length < 3) return;
    setOcupado(true);
    const { error } = await sb.from("project_log_entries").insert({ project_id: id, entry_type: "nota", summary: nota.trim(), author_id: user?.id });
    setOcupado(false);
    if (error) { toast({ title: errorProyecto(error, "No se pudo guardar la nota"), variant: "destructive" }); return; }
    setNota("");
    await cargarBitacora();
  };

  if (falta10) return <Aviso>{MENSAJE_FALTA_10}</Aviso>;
  if (cargando && !proyecto) return <div className="py-16 text-center text-pn-sub"><Loader2 className="mx-auto h-5 w-5 animate-spin" aria-label="Cargando" /></div>;
  if (!proyecto) {
    return (
      <div className="rounded-lg border border-pn-borde bg-white px-6 py-14 text-center">
        <p className="text-sm text-pn-texto">No existe ese proyecto o no estás asignado a él.</p>
        <Link to="/app/proyectos" className="mt-3 inline-block text-xs font-semibold text-pn-navy hover:underline">Volver a Proyectos</Link>
      </div>
    );
  }

  const personasAsignables = esAdmin
    ? usuariosAdmin.map((u) => ({ id: u.id, nombre: u.nombre }))
    : Object.entries(nombres).map(([uid, nombre]) => ({ id: uid, nombre }));
  // Admin y Consultor eligen a cualquiera; los demás, solo al equipo del
  // proyecto (la base lo exige con el 16).
  const delProyecto = new Set([...equipo.map((m) => m.user_id), proyecto.owner_id].filter(Boolean));
  const personasFase = eligeCualquierResponsable(sesion, hay16)
    ? personasDe(nombres)
    : personasDe(nombres).filter((u) => delProyecto.has(u.id));
  const vencida = entregaVencida(proyecto);

  const acciones = (
    <>
      <EstadoBadge status={proyecto.status} />
      <BotonSecundario onClick={() => void recargar()} disabled={cargando}>
        <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar
      </BotonSecundario>
      {puedeEditar(sesion, misFunciones) && (
        <Button className="h-9 bg-pn-navy text-[13px] hover:bg-pn-navy/90" onClick={() => setEditar(true)}>
          <Pencil className="mr-1 h-3.5 w-3.5" /> Editar
        </Button>
      )}
    </>
  );

  return (
    <div>
      {incrustado ? (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-2">{acciones}</div>
      ) : (
        <PageHeader
          eyebrow={`${proyecto.code}${proyecto.is_demo ? " · demostración" : ""}`}
          title={proyecto.name}
          description={`${proyecto.cliente} · ${etiquetaSector(proyecto.sector_module)}`}
          actions={acciones}
        />
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Dato titulo="Etapa">{proyecto.current_phase}. {nombreFase(proyecto.current_phase)}</Dato>
        <Dato titulo="Responsable">{nombreDe(proyecto.owner_id, nombres)}</Dato>
        <Dato titulo="Avance"><Barra pct={avance(susFases)} /></Dato>
        <Dato titulo="Inicio">{fechaCorta(proyecto.start_date)}</Dato>
        <Dato titulo="Fecha de entrega"><span className={vencida ? "text-red-700" : ""}>{fechaCorta(proyecto.target_end_date)}{vencida ? " · vencida" : ""}</span></Dato>
      </div>

      {(proyecto.objective || proyecto.scope) && (
        <section className="mb-4 rounded-lg border border-pn-borde bg-white px-4 py-3 text-[13px]">
          {proyecto.objective && <p><span className="text-pn-sub">Objetivo: </span>{proyecto.objective}</p>}
          {proyecto.scope && <p className="mt-1 whitespace-pre-line"><span className="text-pn-sub">Alcance: </span>{proyecto.scope}</p>}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <section className="rounded-lg border border-pn-borde bg-white">
          <h3 className="border-b border-pn-borde px-4 py-3 text-[14px] font-semibold text-pn-texto">Fases M-DESR</h3>
          {!marcaFases && (
            <p className="px-4 pt-3 text-[12px] text-pn-sub">
              {esAdmin && !hay13
                ? "Para marcar fases sin estar asignado falta ejecutar supabase/setup/propuestas/13-proyectos-panel.sql."
                : hay16
                  ? "Marcan las fases el Administrador, el Consultor del cliente y el elaborador o consultor validador del proyecto."
                  : "Marcan las fases el elaborador y el consultor validador del proyecto."}
            </p>
          )}
          <ol className="divide-y divide-pn-borde">
            {FASES.map((nombre, i) => {
              const n = i + 1;
              const f = susFases.find((x) => x.phase === n);
              const responsable = f?.assigned_to ?? null;
              return (
                <li key={n} className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px] ${n === proyecto.current_phase ? "bg-pn-calido/60" : ""}`}>
                  <div className="min-w-0">
                    <div className="text-pn-texto">{n}. {nombre}{n === proyecto.current_phase && <span className="ml-1.5 text-[11px] text-pn-sub">(actual)</span>}</div>
                    {hay16 && f && !marcaFases && (
                      <div className="text-[11px] text-pn-sub">Responsable: {nombreDe(responsable, nombres)}</div>
                    )}
                    {f?.started_at && f.status !== "pendiente" && (
                      <div className="text-[11px] text-pn-sub">Iniciada el {fechaDeMomento(f.started_at)}</div>
                    )}
                    {f?.status === "completada" && f.completed_at && (
                      <div className="text-[11px] text-pn-sub">
                        Completada el {fechaDeMomento(f.completed_at)}{f.completed_by && nombres[f.completed_by] ? ` por ${nombres[f.completed_by]}` : ""}
                      </div>
                    )}
                    {f?.notes && <div className="text-[11px] text-pn-sub">{f.notes}</div>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                  {hay16 && marcaFases && f && (
                    <Select value={responsable ?? NADIE} onValueChange={(v) => void asignarFase(n, v === NADIE ? null : v)}>
                      <SelectTrigger className="h-8 w-44 text-[12px]" aria-label={`Responsable de la fase ${n}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NADIE}>Sin asignar</SelectItem>
                        {responsable && !personasFase.some((u) => u.id === responsable) && (
                          <SelectItem value={responsable}>{nombreDe(responsable, nombres)}</SelectItem>
                        )}
                        {personasFase.map((u) => <SelectItem key={u.id} value={u.id}>{u.nombre}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  )}
                  {marcaFases && f ? (
                    <Select value={f.status} onValueChange={(v) => {
                      if (v === "no_aplica") { setMotivo(""); setPendiente({ tipo: "no_aplica", fase: n }); }
                      else void cambiarFase(n, v);
                    }}>
                      <SelectTrigger className="h-8 w-36 text-[12px]" aria-label={`Estado de la fase ${n}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{ESTADOS_FASE.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
                    </Select>
                  ) : (
                    <span className="text-[12px] text-pn-sub">{f ? etiquetaEstadoFase(f.status) : "—"}</span>
                  )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="space-y-4">
          <section className="rounded-lg border border-pn-borde bg-white">
            <h3 className="border-b border-pn-borde px-4 py-3 text-[14px] font-semibold text-pn-texto">Equipo</h3>
            <ul className="divide-y divide-pn-borde">
              {equipo.length === 0 && <li className="px-4 py-3 text-[13px] text-pn-sub">Nadie asignado todavía.</li>}
              {equipo.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px]">
                  <div>
                    <div className="text-pn-texto">{nombreDe(m.user_id, nombres)}</div>
                    <div className="text-[11px] text-pn-sub">{etiquetaFuncion(m.project_function)} · desde {fechaCorta(m.assigned_at)}</div>
                  </div>
                  {asigna && (
                    <Button type="button" size="icon" variant="ghost" className="h-8 w-8"
                      aria-label={`Dar de baja a ${nombreDe(m.user_id, nombres)} como ${etiquetaFuncion(m.project_function)}`}
                      onClick={() => { setMotivo(""); setPendiente({ tipo: "baja", miembro: m }); }}>
                      <UserMinus className="h-4 w-4 text-pn-sub" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {asigna && (
              <div className="space-y-2 border-t border-pn-borde px-4 py-3">
                <div className="grid grid-cols-2 gap-2">
                  <Select value={nuevo.user_id || undefined} onValueChange={(v) => setNuevo({ ...nuevo, user_id: v })}>
                    <SelectTrigger className="h-9 text-[12px]" aria-label="Persona a asignar"><SelectValue placeholder="Persona" /></SelectTrigger>
                    <SelectContent>{personasAsignables.map((u) => <SelectItem key={u.id} value={u.id}>{u.nombre}</SelectItem>)}</SelectContent>
                  </Select>
                  <Select value={nuevo.funcion} onValueChange={(v) => setNuevo({ ...nuevo, funcion: v })}>
                    <SelectTrigger className="h-9 text-[12px]" aria-label="Función en el proyecto"><SelectValue /></SelectTrigger>
                    <SelectContent>{FUNCIONES.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <Input className="h-9 text-[12px]" placeholder="Motivo de la asignación" aria-label="Motivo de la asignación"
                  value={nuevo.motivo} onChange={(e) => setNuevo({ ...nuevo, motivo: e.target.value })} />
                <BotonSecundario onClick={() => void asignar()} disabled={ocupado}><UserPlus className="h-3.5 w-3.5" /> Asignar</BotonSecundario>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-pn-borde bg-white">
            <h3 className="border-b border-pn-borde px-4 py-3 text-[14px] font-semibold text-pn-texto">Bitácora</h3>
            {veContenido && (
              <div className="flex gap-2 px-4 pt-3">
                <Input className="h-9 text-[12px]" placeholder="Agregar una nota" aria-label="Nota para la bitácora" value={nota} onChange={(e) => setNota(e.target.value)} />
                <BotonSecundario onClick={() => void agregarNota()} disabled={ocupado || nota.trim().length < 3}>Agregar</BotonSecundario>
              </div>
            )}
            <ul className="max-h-80 divide-y divide-pn-borde overflow-y-auto">
              {bitacora.length === 0 && (
                <li className="px-4 py-3 text-[13px] text-pn-sub">
                  {veContenido ? "Sin registros." : (hay16 ? "La bitácora solo la ven el Administrador, el Consultor del cliente y las personas asignadas al proyecto." : "La bitácora solo la ven las personas asignadas al proyecto.")}
                </li>
              )}
              {bitacora.map((b) => (
                <li key={b.id} className="px-4 py-2.5 text-[13px]">
                  <div className="text-pn-texto">{b.summary}</div>
                  <div className="text-[11px] text-pn-sub">{fechaCorta(b.occurred_at)} · {nombreDe(b.author_id, nombres)}</div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {editar && (
        <FormularioProyecto
          abierto={editar} onCerrar={() => setEditar(false)} sesion={sesion} usuarioId={user?.id}
          codigos={proyectos.map((p) => p.code)} nombres={nombres} proyecto={proyecto}
          onGuardado={() => { setEditar(false); void recargar(); }}
        />
      )}

      <AlertDialog open={!!pendiente} onOpenChange={(v) => { if (!v) setPendiente(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendiente?.tipo === "no_aplica"
                ? `¿La fase ${pendiente.fase} no aplica?`
                : pendiente?.tipo === "baja"
                  ? `¿Dar de baja a ${nombreDe(pendiente.miembro.user_id, nombres)}?`
                  : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendiente?.tipo === "no_aplica"
                ? "Escribe por qué. La justificación queda en la fase."
                : "La asignación no se borra: queda en el historial con la fecha y el motivo."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1">
            <Label htmlFor="p-motivo" className="text-[12px] text-pn-sub">Motivo</Label>
            <Textarea id="p-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={ocupado} onClick={(e) => { e.preventDefault(); void confirmar(); }}>
              {pendiente?.tipo === "no_aplica" ? "Marcar no aplica" : "Dar de baja"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
