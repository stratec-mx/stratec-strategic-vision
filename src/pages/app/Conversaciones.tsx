// Conversaciones del asistente virtual del sitio y de WhatsApp (Greky).
// Solo el Administrador: ve los mensajes, las señales de riesgo, bloquea y borra.
// Tablas y funciones: supabase/setup/propuestas/12-conversaciones.sql. Bloquear,
// desbloquear y borrar pasan por funciones de la base que dejan registro.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2, RefreshCw, ShieldBan, ShieldCheck, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ACCION_BITACORA, COLUMNAS_CONVERSACION, ETIQUETA_NIVEL, ETIQUETA_TIPO, FILTROS_INICIALES, MENSAJE_FALTA_12, SENALES,
  detalleBitacora, enRango, errorDeBloqueo, etiquetaSenal, faltaScript12, filtrar, navegadorCorto, nivelDeRiesgo, pesoSenal,
  rangoDeFechas, resumen, volumenPorOrigen,
  type Bloqueo, type Canal, type Conversacion, type Filtros, type Mensaje, type RegistroBitacora, type TipoBloqueo,
} from "@/lib/conversaciones";

// Tablas y funciones del script 12; aún no están en los tipos generados.
const sb = supabase as unknown as SupabaseClient;
const LIMITE = 500;
// Respaldo si el tiempo real no está activo (script 12b) o se corta la conexión.
const CADA_MS = 60_000;
const EN_VIVO = "stratec_conversaciones_en_vivo";

const hora = (d: Date) => d.toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit", second: "2-digit" });

const fecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

const COLOR_NIVEL = {
  alto: "bg-red-50 text-red-800 border-red-200",
  medio: "bg-amber-50 text-amber-800 border-amber-200",
  bajo: "bg-yellow-50 text-yellow-800 border-yellow-200",
  ninguno: "bg-pn-calido text-pn-sub border-pn-borde",
} as const;

const Etiqueta = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] ${className}`}>{children}</span>
);

const Senales = ({ flags }: { flags: string[] }) => (
  <div className="flex flex-wrap gap-1">
    {[...flags].sort((a, b) => pesoSenal(b) - pesoSenal(a)).map((f) => (
      <Etiqueta key={f} className={pesoSenal(f) >= 3 ? COLOR_NIVEL.alto : pesoSenal(f) === 2 ? COLOR_NIVEL.medio : COLOR_NIVEL.bajo}>
        {etiquetaSenal(f)}
      </Etiqueta>
    ))}
  </div>
);

const Tarjeta = ({ titulo, valor, nota }: { titulo: string; valor: number | string; nota?: string }) => (
  <div className="rounded-lg border border-pn-borde bg-white px-4 py-3">
    <div className="text-[12px] text-pn-sub">{titulo}</div>
    <div className="tnum text-[22px] font-semibold text-pn-texto">{valor}</div>
    {nota && <div className="text-[11px] text-pn-sub">{nota}</div>}
  </div>
);

type Pendiente =
  | { tipo: "bloquear"; kind: TipoBloqueo; value: string; conversacion?: string }
  | { tipo: "desbloquear"; bloqueo: Bloqueo }
  | { tipo: "borrar"; ids: string[] }
  | { tipo: "rango"; desde: string; hasta: string; canal: "todos" | Canal; soloSinProspecto: boolean; cuantas: number };

export default function Conversaciones() {
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const [conversaciones, setConversaciones] = useState<Conversacion[]>([]);
  const [bloqueos, setBloqueos] = useState<Bloqueo[]>([]);
  const [bitacora, setBitacora] = useState<RegistroBitacora[]>([]);
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState(true);
  const [falta12, setFalta12] = useState(false);
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INICIALES);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [abierta, setAbierta] = useState<Conversacion | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null);
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [nuevo, setNuevo] = useState<{ kind: TipoBloqueo; value: string }>({ kind: "ip", value: "" });
  const [rango, setRango] = useState({ desde: "", hasta: "", canal: "todos" as "todos" | Canal, soloSinProspecto: true });

  const [enVivo, setEnVivo] = useState(() => {
    try { return localStorage.getItem(EN_VIVO) !== "0"; } catch { return true; }
  });
  const [tiempoReal, setTiempoReal] = useState(false);
  const [actualizado, setActualizado] = useState<Date | null>(null);
  const [versionMensajes, setVersionMensajes] = useState(0);
  const enCurso = useRef(false);

  // silencioso: actualización automática (sin indicador de carga, sin avisos
  // repetidos de error y sin perder lo seleccionado).
  const cargar = useCallback(async (silencioso = false) => {
    if (silencioso && enCurso.current) return;
    enCurso.current = true;
    if (!silencioso) setCargando(true);
    const [c, b, l, p] = await Promise.all([
      sb.from("chat_conversations").select(COLUMNAS_CONVERSACION).order("last_message_at", { ascending: false }).limit(LIMITE),
      sb.from("chat_blocks").select("*").order("active", { ascending: false }).order("created_at", { ascending: false }).limit(300),
      sb.from("chat_audit_log").select("*").order("created_at", { ascending: false }).limit(200),
      sb.from("profiles").select("id, full_name, email"),
    ]);
    const err = c.error ?? b.error ?? l.error;
    setFalta12(faltaScript12(err));
    if (err && !faltaScript12(err) && !silencioso) toast({ title: "No se pudieron leer las conversaciones", description: err.message, variant: "destructive" });
    if (silencioso && err) { enCurso.current = false; return; }
    const lista = (c.data as Conversacion[] | null) ?? [];
    setConversaciones(lista);
    // El detalle abierto se queda con la versión nueva (si siguió escribiendo).
    setAbierta((a) => (a ? lista.find((x) => x.id === a.id) ?? a : a));
    setBloqueos((b.data as Bloqueo[] | null) ?? []);
    setBitacora((l.data as RegistroBitacora[] | null) ?? []);
    setNombres(Object.fromEntries(((p.data as { id: string; full_name: string | null; email: string | null }[] | null) ?? [])
      .map((u) => [u.id, u.full_name || u.email || "Usuario"])));
    if (silencioso) {
      const ids = new Set(lista.map((x) => x.id));
      setSeleccion((sel) => new Set([...sel].filter((id) => ids.has(id))));
    } else {
      setSeleccion(new Set());
    }
    setActualizado(new Date());
    setCargando(false);
    enCurso.current = false;
  }, [toast]);

  useEffect(() => { if (isAdmin) void cargar(); }, [isAdmin, cargar]);

  // Cada minuto y al volver a la pestaña.
  useEffect(() => {
    if (!isAdmin || !enVivo) return;
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void cargar(true); }, CADA_MS);
    const alVolver = () => { if (document.visibilityState === "visible") void cargar(true); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", alVolver); };
  }, [isAdmin, enVivo, cargar]);

  // Al instante: Supabase Realtime avisa de cada mensaje o conversación nueva
  // (requiere el script 12b). Se agrupan los avisos de un mismo turno.
  const abiertaId = abierta?.id ?? null;
  const abiertaRef = useRef<string | null>(null);
  abiertaRef.current = abiertaId;
  useEffect(() => {
    if (!isAdmin || !enVivo || typeof sb.channel !== "function") return;
    let espera: number | undefined;
    const avisar = (conversacion?: string) => {
      if (conversacion && conversacion === abiertaRef.current) setVersionMensajes((v) => v + 1);
      window.clearTimeout(espera);
      espera = window.setTimeout(() => void cargar(true), 1200);
    };
    const canal = sb.channel("panel-conversaciones")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" },
        (p: { new?: { conversation_id?: string } }) => avisar(p.new?.conversation_id))
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_conversations" }, () => avisar())
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_blocks" }, () => avisar())
      .subscribe((estado: string) => setTiempoReal(estado === "SUBSCRIBED"));
    return () => { window.clearTimeout(espera); setTiempoReal(false); void sb.removeChannel(canal); };
  }, [isAdmin, enVivo, cargar]);

  const ultimoMensaje = abierta?.last_message_at ?? null;
  const mensajesDe = useRef<string | null>(null);
  useEffect(() => {
    if (!abiertaId) { mensajesDe.current = null; return; }
    // Solo se muestra "cargando" al abrir otra conversación, no al refrescar la misma.
    if (mensajesDe.current !== abiertaId) setMensajes(null);
    mensajesDe.current = abiertaId;
    sb.from("chat_messages").select("id, role, content, flags, created_at").eq("conversation_id", abiertaId)
      .order("created_at").order("id").then(({ data, error }) => {
        if (error) toast({ title: "No se pudieron leer los mensajes", description: error.message, variant: "destructive" });
        if (mensajesDe.current !== abiertaId) return;
        setMensajes((data as Mensaje[] | null) ?? []);
      });
  }, [abiertaId, ultimoMensaje, versionMensajes, toast]);

  const cambiarEnVivo = (v: boolean) => {
    setEnVivo(v);
    try { localStorage.setItem(EN_VIVO, v ? "1" : "0"); } catch { /* sin almacenamiento */ }
    if (v) void cargar(true);
  };

  const visibles = useMemo(() => filtrar(conversaciones, filtros), [conversaciones, filtros]);
  const totales = useMemo(() => resumen(conversaciones), [conversaciones]);
  const volumen = useMemo(() => volumenPorOrigen(conversaciones), [conversaciones]);
  const activos = useMemo(() => new Set(bloqueos.filter((b) => b.active).map((b) => `${b.kind}:${b.value}`)), [bloqueos]);
  const quien = (id: string | null) => (id ? nombres[id] ?? "Usuario eliminado" : "Sistema");

  if (!isAdmin) {
    return (
      <div className="rounded-lg border border-pn-borde bg-white p-12 text-center">
        <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-pn-sub" />
        <div className="text-[15px] font-semibold text-pn-texto">Solo para el Administrador</div>
        <p className="mx-auto mt-2 max-w-md text-[13px] text-pn-sub">
          Las conversaciones incluyen IP y datos de contacto de los visitantes. Solo un administrador puede verlas, bloquear y borrar.
        </p>
      </div>
    );
  }

  const ejecutar = async () => {
    if (!pendiente) return;
    setOcupado(true);
    let error: { message: string } | null = null;
    let aviso = "";
    if (pendiente.tipo === "bloquear") {
      ({ error } = await sb.rpc("chat_block", { p_kind: pendiente.kind, p_value: pendiente.value, p_reason: motivo || null, p_conversation: pendiente.conversacion ?? null }));
      aviso = `${ETIQUETA_TIPO[pendiente.kind]} bloqueado. El asistente ya no le responde.`;
    } else if (pendiente.tipo === "desbloquear") {
      ({ error } = await sb.rpc("chat_unblock", { p_id: pendiente.bloqueo.id, p_reason: motivo || null }));
      aviso = "Desbloqueado.";
    } else if (pendiente.tipo === "borrar") {
      const r = await sb.rpc("chat_delete_conversations", { p_ids: pendiente.ids });
      error = r.error;
      aviso = `${r.data ?? 0} conversaciones borradas.`;
    } else {
      const r = await sb.rpc("chat_delete_range", {
        p_desde: pendiente.desde, p_hasta: pendiente.hasta, p_canal: pendiente.canal === "todos" ? null : pendiente.canal,
        p_solo_sin_prospecto: pendiente.soloSinProspecto,
      });
      error = r.error;
      aviso = `${r.data ?? 0} conversaciones borradas.`;
    }
    setOcupado(false);
    if (error) {
      toast({ title: "No se pudo completar", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: aviso });
    if (pendiente.tipo === "borrar" && abierta && pendiente.ids.includes(abierta.id)) setAbierta(null);
    setPendiente(null);
    setMotivo("");
    void cargar();
  };

  const pedirBloqueo = (kind: TipoBloqueo, value: string, conversacion?: string) => {
    const e = errorDeBloqueo(kind, value);
    if (e) { toast({ title: e, variant: "destructive" }); return; }
    setMotivo("");
    setPendiente({ tipo: "bloquear", kind, value: value.trim(), conversacion });
  };

  const pedirRango = () => {
    const r = rangoDeFechas(rango.desde, rango.hasta);
    if (!r) { toast({ title: "Elige un rango de fechas válido", variant: "destructive" }); return; }
    const cuantas = enRango(conversaciones, r, rango.canal, rango.soloSinProspecto).length;
    setPendiente({ tipo: "rango", ...r, canal: rango.canal, soloSinProspecto: rango.soloSinProspecto, cuantas });
  };

  const alternar = (id: string) => setSeleccion((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const todasMarcadas = visibles.length > 0 && visibles.every((c) => seleccion.has(c.id));

  const botonesBloqueo = (c: Conversacion) => {
    const opciones: { kind: TipoBloqueo; value: string }[] = [];
    if (c.ip) opciones.push({ kind: "ip", value: c.ip });
    if (c.phone) opciones.push({ kind: "phone", value: c.phone });
    if (c.email) opciones.push({ kind: "email", value: c.email });
    return opciones;
  };

  return (
    <div>
      <PageHeader
        title="Conversaciones del asistente"
        description="Lo que preguntan los visitantes del sitio y los clientes de WhatsApp, con señales automáticas de posible ataque o búsqueda de información interna. Las señales son para revisar: no son un veredicto."
        actions={
          <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-[12px] text-pn-sub" title={enVivo
            ? (tiempoReal ? "Los mensajes nuevos aparecen al instante." : "Se actualiza cada minuto. Para verlos al instante corre el script 12b.")
            : "Actualización automática apagada."}>
            <Checkbox checked={enVivo} onCheckedChange={(v) => cambiarEnVivo(v === true)} aria-label="Actualizar automáticamente" />
            <span className="inline-flex items-center gap-1.5">
              {enVivo && (
                <span className="relative flex h-2 w-2" aria-hidden>
                  {tiempoReal && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />}
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${tiempoReal ? "bg-green-500" : "bg-amber-400"}`} />
                </span>
              )}
              {enVivo ? (tiempoReal ? "En vivo" : "Cada minuto") : "Automático apagado"}
              {actualizado && <span className="tnum">· {hora(actualizado)}</span>}
            </span>
          </label>
          <button type="button" onClick={() => void cargar()} disabled={cargando}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-pn-borde bg-white px-3.5 text-[13px] font-medium text-pn-texto hover:bg-pn-calido disabled:opacity-50">
            <RefreshCw className={`h-3.5 w-3.5 ${cargando ? "animate-spin" : ""}`} /> Actualizar
          </button>
          </div>
        }
      />

      {falta12 && (
        <div role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">{MENSAJE_FALTA_12}</div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tarjeta titulo="Conversaciones" valor={totales.total} nota={totales.total >= LIMITE ? `Se muestran las ${LIMITE} más recientes` : undefined} />
        <Tarjeta titulo="Con señales" valor={totales.conRiesgo} />
        <Tarjeta titulo="Riesgo alto" valor={totales.altas} />
        <Tarjeta titulo="Terminaron en prospecto" valor={totales.prospectos} />
        <Tarjeta titulo="Intentos bloqueados" valor={totales.intentosBloqueados} />
      </div>

      <Tabs defaultValue="conversaciones">
        <TabsList>
          <TabsTrigger value="conversaciones">Conversaciones</TabsTrigger>
          <TabsTrigger value="bloqueos">Bloqueos ({bloqueos.filter((b) => b.active).length})</TabsTrigger>
          <TabsTrigger value="bitacora">Bitácora</TabsTrigger>
        </TabsList>

        <TabsContent value="conversaciones" className="space-y-4">
          {volumen.some((v) => v.conversaciones > 1) && (
            <div className="rounded-lg border border-pn-borde bg-white px-4 py-3">
              <div className="mb-2 text-[13px] font-semibold text-pn-texto">Más activos en las últimas 24 h</div>
              <ul className="flex flex-wrap gap-2 text-[12px]">
                {volumen.map((v) => (
                  <li key={`${v.canal}:${v.origen}`}>
                    <button type="button" onClick={() => setFiltros({ ...FILTROS_INICIALES, texto: v.origen })}
                      className="rounded border border-pn-borde px-2 py-1 hover:bg-pn-calido">
                      {v.canal === "whatsapp" ? "WhatsApp " : "IP "}<span className="font-mono">{v.origen}</span> · {v.conversaciones} conv. · {v.mensajes} msj.
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3 rounded-lg border border-pn-borde bg-white px-4 py-3">
            <div className="space-y-1">
              <Label className="text-[12px] text-pn-sub">Canal</Label>
              <Select value={filtros.canal} onValueChange={(v) => setFiltros({ ...filtros, canal: v as Filtros["canal"] })}>
                <SelectTrigger className="h-9 w-36" aria-label="Canal"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="web">Sitio web</SelectItem>
                  <SelectItem value="whatsapp">WhatsApp</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[12px] text-pn-sub">Señal</Label>
              <Select value={filtros.senal} onValueChange={(v) => setFiltros({ ...filtros, senal: v })}>
                <SelectTrigger className="h-9 w-56" aria-label="Señal"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas</SelectItem>
                  <SelectItem value="riesgo">Cualquier señal</SelectItem>
                  {SENALES.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[12px] text-pn-sub">Prospecto</Label>
              <Select value={filtros.prospecto} onValueChange={(v) => setFiltros({ ...filtros, prospecto: v as Filtros["prospecto"] })}>
                <SelectTrigger className="h-9 w-32" aria-label="Prospecto"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="si">Sí</SelectItem>
                  <SelectItem value="no">No</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-[200px] flex-1 space-y-1">
              <Label htmlFor="buscar-conv" className="text-[12px] text-pn-sub">Buscar</Label>
              <Input id="buscar-conv" className="h-9" placeholder="IP, teléfono, correo, nombre o página" value={filtros.texto}
                onChange={(e) => setFiltros({ ...filtros, texto: e.target.value })} />
            </div>
            {seleccion.size > 0 && (
              <Button variant="destructive" className="h-9" onClick={() => setPendiente({ tipo: "borrar", ids: [...seleccion] })}>
                <Trash2 className="mr-1 h-4 w-4" /> Borrar {seleccion.size} seleccionadas
              </Button>
            )}
          </div>

          <div className="overflow-x-auto rounded-lg border border-pn-borde bg-white">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[12px] text-pn-sub">
                  <th className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">
                    <Checkbox aria-label="Seleccionar todas" checked={todasMarcadas}
                      onCheckedChange={(v) => setSeleccion(v ? new Set(visibles.map((c) => c.id)) : new Set())} />
                  </th>
                  <th className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">Último mensaje</th>
                  <th className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">Canal</th>
                  <th className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">Origen</th>
                  <th className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">Contacto</th>
                  <th className="border-b border-pn-borde bg-pn-calido px-3 py-2.5 text-right">Mensajes</th>
                  <th className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">Riesgo</th>
                  <th className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">Señales</th>
                </tr>
              </thead>
              <tbody>
                {cargando && (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-pn-sub"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
                )}
                {!cargando && visibles.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-pn-sub">
                    {conversaciones.length ? "Ninguna conversación coincide con los filtros." : "Todavía no hay conversaciones registradas."}
                  </td></tr>
                )}
                {!cargando && visibles.map((c) => {
                  const nivel = nivelDeRiesgo(c.risk_score);
                  const bloqueada = (c.ip && activos.has(`ip:${c.ip}`)) || (c.phone && activos.has(`phone:${c.phone.replace(/\D/g, "").slice(-10)}`)) || (c.email && activos.has(`email:${c.email.toLowerCase()}`));
                  return (
                    <tr key={c.id} className="cursor-pointer border-b border-pn-borde last:border-0 hover:bg-pn-calido/60" onClick={() => setAbierta(c)}>
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <Checkbox aria-label="Seleccionar conversación" checked={seleccion.has(c.id)} onCheckedChange={() => alternar(c.id)} />
                      </td>
                      <td className="tnum whitespace-nowrap px-3 py-2.5 text-pn-texto">{fecha(c.last_message_at)}</td>
                      <td className="px-3 py-2.5">{c.channel === "web" ? "Sitio" : "WhatsApp"}</td>
                      <td className="px-3 py-2.5">
                        {c.channel === "web" ? (
                          <>
                            <div className="font-mono text-[12px]">{c.ip ?? c.ip_prefix ?? "—"}</div>
                            <div className="text-[11px] text-pn-sub">{c.page_path ?? "—"} · {navegadorCorto(c.user_agent)}</div>
                          </>
                        ) : <span className="font-mono text-[12px]">{c.phone}</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{c.contact_name ?? c.email ?? "—"}</div>
                        <div className="flex flex-wrap gap-1">
                          {c.is_lead && <Etiqueta className="border-emerald-200 bg-emerald-50 text-emerald-800">Prospecto</Etiqueta>}
                          {bloqueada && <Etiqueta className={COLOR_NIVEL.alto}>Bloqueado</Etiqueta>}
                        </div>
                      </td>
                      <td className="tnum px-3 py-2.5 text-right">{c.message_count}</td>
                      <td className="px-3 py-2.5"><Etiqueta className={COLOR_NIVEL[nivel]}>{ETIQUETA_NIVEL[nivel]}</Etiqueta></td>
                      <td className="px-3 py-2.5"><Senales flags={c.risk_flags} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-pn-borde bg-white px-4 py-3">
            <div className="mb-2 text-[13px] font-semibold text-pn-texto">Borrar conversaciones por fecha</div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="rango-desde" className="text-[12px] text-pn-sub">Desde</Label>
                <Input id="rango-desde" type="date" className="h-9" value={rango.desde} onChange={(e) => setRango({ ...rango, desde: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rango-hasta" className="text-[12px] text-pn-sub">Hasta (incluido)</Label>
                <Input id="rango-hasta" type="date" className="h-9" value={rango.hasta} onChange={(e) => setRango({ ...rango, hasta: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-[12px] text-pn-sub">Canal</Label>
                <Select value={rango.canal} onValueChange={(v) => setRango({ ...rango, canal: v as "todos" | Canal })}>
                  <SelectTrigger className="h-9 w-36" aria-label="Canal a borrar"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="web">Sitio web</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <label className="flex h-9 items-center gap-2 text-[13px]">
                <Checkbox checked={rango.soloSinProspecto} onCheckedChange={(v) => setRango({ ...rango, soloSinProspecto: !!v })} />
                No borrar las que terminaron en prospecto
              </label>
              <Button variant="outline" className="h-9" onClick={pedirRango}><Trash2 className="mr-1 h-4 w-4" /> Borrar rango…</Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="bloqueos" className="space-y-4">
          <div className="flex flex-wrap items-end gap-3 rounded-lg border border-pn-borde bg-white px-4 py-3">
            <div className="space-y-1">
              <Label className="text-[12px] text-pn-sub">Tipo</Label>
              <Select value={nuevo.kind} onValueChange={(v) => setNuevo({ ...nuevo, kind: v as TipoBloqueo })}>
                <SelectTrigger className="h-9 w-36" aria-label="Tipo de bloqueo"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ip">IP</SelectItem>
                  <SelectItem value="phone">Teléfono</SelectItem>
                  <SelectItem value="email">Correo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-[220px] flex-1 space-y-1">
              <Label htmlFor="valor-bloqueo" className="text-[12px] text-pn-sub">Valor</Label>
              <Input id="valor-bloqueo" className="h-9" value={nuevo.value} onChange={(e) => setNuevo({ ...nuevo, value: e.target.value })}
                placeholder={nuevo.kind === "ip" ? "189.203.10.77" : nuevo.kind === "phone" ? "777 123 4567" : "correo@ejemplo.com"} />
            </div>
            <Button className="h-9" onClick={() => pedirBloqueo(nuevo.kind, nuevo.value)}><ShieldBan className="mr-1 h-4 w-4" /> Bloquear…</Button>
          </div>
          <p className="text-[12px] text-pn-sub">
            En el chat del sitio el bloqueo aplica a la IP y a los teléfonos o correos que la persona escriba. En WhatsApp aplica al número
            cuando Greky tenga activada la consulta de bloqueos.
          </p>
          <div className="overflow-x-auto rounded-lg border border-pn-borde bg-white">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[12px] text-pn-sub">
                  {["Estado", "Tipo", "Valor", "Motivo", "Bloqueó", "Desbloqueó", ""].map((h) => (
                    <th key={h} className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bloqueos.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-pn-sub">No hay bloqueos.</td></tr>}
                {bloqueos.map((b) => (
                  <tr key={b.id} className="border-b border-pn-borde last:border-0">
                    <td className="px-3 py-2.5">{b.active ? <Etiqueta className={COLOR_NIVEL.alto}>Activo</Etiqueta> : <Etiqueta className={COLOR_NIVEL.ninguno}>Retirado</Etiqueta>}</td>
                    <td className="px-3 py-2.5">{ETIQUETA_TIPO[b.kind]}</td>
                    <td className="px-3 py-2.5 font-mono text-[12px]">{b.value}</td>
                    <td className="px-3 py-2.5 text-pn-sub">{b.reason ?? "—"}</td>
                    <td className="px-3 py-2.5 text-[12px]">{quien(b.created_by)}<div className="text-pn-sub">{fecha(b.created_at)}</div></td>
                    <td className="px-3 py-2.5 text-[12px]">
                      {b.removed_at ? <>{quien(b.removed_by)}<div className="text-pn-sub">{fecha(b.removed_at)}{b.removal_reason ? ` · ${b.removal_reason}` : ""}</div></> : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {b.active && <Button variant="outline" size="sm" onClick={() => { setMotivo(""); setPendiente({ tipo: "desbloquear", bloqueo: b }); }}>Desbloquear…</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="bitacora">
          <div className="overflow-x-auto rounded-lg border border-pn-borde bg-white">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[12px] text-pn-sub">
                  {["Fecha", "Quién", "Acción", "Detalle"].map((h) => <th key={h} className="border-b border-pn-borde bg-pn-calido px-3 py-2.5">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {bitacora.length === 0 && <tr><td colSpan={4} className="px-4 py-10 text-center text-pn-sub">Sin movimientos.</td></tr>}
                {bitacora.map((r) => (
                  <tr key={r.id} className="border-b border-pn-borde last:border-0">
                    <td className="tnum whitespace-nowrap px-3 py-2.5">{fecha(r.created_at)}</td>
                    <td className="px-3 py-2.5">{quien(r.actor)}</td>
                    <td className="px-3 py-2.5">{ACCION_BITACORA[r.action] ?? r.action}</td>
                    <td className="px-3 py-2.5 text-pn-sub">{detalleBitacora(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Detalle de una conversación */}
      <Sheet open={!!abierta} onOpenChange={(o) => { if (!o) setAbierta(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {abierta && (
            <>
              <SheetHeader>
                <SheetTitle>{abierta.channel === "web" ? "Chat del sitio" : "WhatsApp"} · {fecha(abierta.started_at)}</SheetTitle>
                <SheetDescription>
                  {abierta.message_count} mensajes · último {fecha(abierta.last_message_at)}
                </SheetDescription>
              </SheetHeader>
              <dl className="mt-4 grid grid-cols-[120px_1fr] gap-x-3 gap-y-1 text-[13px]">
                {abierta.channel === "web" && <>
                  <dt className="text-pn-sub">IP</dt><dd className="font-mono">{abierta.ip ?? `${abierta.ip_prefix ?? "—"} (recortada)`}</dd>
                  <dt className="text-pn-sub">Navegador</dt><dd className="break-words text-[12px]">{abierta.user_agent ?? "—"}</dd>
                  <dt className="text-pn-sub">Página</dt><dd>{abierta.page_path ?? "—"}</dd>
                </>}
                <dt className="text-pn-sub">Contacto</dt>
                <dd>{[abierta.contact_name, abierta.phone, abierta.email].filter(Boolean).join(" · ") || "—"}</dd>
                <dt className="text-pn-sub">Prospecto</dt>
                <dd>{abierta.is_lead ? (abierta.lead_id ? <Link className="underline" to="/app/leads">Sí, ver en Prospectos</Link> : "Sí") : "No"}</dd>
                <dt className="text-pn-sub">Riesgo</dt>
                <dd className="space-y-1"><Etiqueta className={COLOR_NIVEL[nivelDeRiesgo(abierta.risk_score)]}>{ETIQUETA_NIVEL[nivelDeRiesgo(abierta.risk_score)]} ({abierta.risk_score})</Etiqueta><Senales flags={abierta.risk_flags} /></dd>
                {abierta.blocked_hits > 0 && <><dt className="text-pn-sub">Bloqueado</dt><dd>{abierta.blocked_hits} mensajes recibieron el aviso neutro</dd></>}
                {abierta.summary && <><dt className="text-pn-sub">Resumen</dt><dd>{abierta.summary}</dd></>}
              </dl>

              <div className="mt-4 flex flex-wrap gap-2">
                {botonesBloqueo(abierta).map((o) => {
                  const ya = activos.has(`${o.kind}:${o.kind === "phone" ? o.value.replace(/\D/g, "").slice(-10) : o.value.toLowerCase()}`);
                  return (
                    <Button key={o.kind} variant="outline" size="sm" disabled={ya} onClick={() => pedirBloqueo(o.kind, o.value, abierta.id)}>
                      <ShieldBan className="mr-1 h-4 w-4" /> {ya ? `${ETIQUETA_TIPO[o.kind]} ya bloqueado` : `Bloquear ${ETIQUETA_TIPO[o.kind].toLowerCase()}`}
                    </Button>
                  );
                })}
                <Button variant="destructive" size="sm" onClick={() => setPendiente({ tipo: "borrar", ids: [abierta.id] })}>
                  <Trash2 className="mr-1 h-4 w-4" /> Borrar conversación
                </Button>
              </div>

              <ol className="mt-5 space-y-2" aria-label="Mensajes">
                {mensajes === null && <li className="text-center text-pn-sub"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></li>}
                {mensajes?.length === 0 && <li className="text-[13px] text-pn-sub">Sin mensajes guardados.</li>}
                {mensajes?.map((m) => (
                  <li key={m.id} className={m.role === "user" ? "mr-8" : "ml-8"}>
                    <div className={`whitespace-pre-wrap rounded-md border px-3 py-2 text-[13px] ${m.role === "user" ? "border-pn-borde bg-white" : "border-transparent bg-pn-calido"}`}>
                      {m.content}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-pn-sub">
                      {m.role === "user" ? (abierta.channel === "web" ? "Visitante" : "Cliente") : "Asistente"} · {fecha(m.created_at)}
                      {m.flags.length > 0 && <Senales flags={m.flags} />}
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Confirmación de toda acción */}
      <AlertDialog open={!!pendiente} onOpenChange={(o) => { if (!o && !ocupado) setPendiente(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendiente?.tipo === "bloquear" && `¿Bloquear ${ETIQUETA_TIPO[pendiente.kind].toLowerCase()} ${pendiente.value}?`}
              {pendiente?.tipo === "desbloquear" && `¿Desbloquear ${ETIQUETA_TIPO[pendiente.bloqueo.kind].toLowerCase()} ${pendiente.bloqueo.value}?`}
              {pendiente?.tipo === "borrar" && `¿Borrar ${pendiente.ids.length === 1 ? "esta conversación" : `${pendiente.ids.length} conversaciones`}?`}
              {pendiente?.tipo === "rango" && `¿Borrar ${pendiente.cuantas} conversaciones del rango?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendiente?.tipo === "bloquear" && "El asistente dejará de responder y dará un mensaje neutro. Queda registrado quién bloqueó y cuándo; se puede desbloquear después."}
              {pendiente?.tipo === "desbloquear" && "El asistente volverá a responder. Queda registrado quién desbloqueó y cuándo."}
              {pendiente?.tipo === "borrar" && "Se borran los mensajes de forma definitiva; no se puede deshacer. Los prospectos que hayan dejado sus datos siguen en Prospectos."}
              {pendiente?.tipo === "rango" && `Se borran de forma definitiva las conversaciones cuyo último mensaje cae entre las fechas elegidas${pendiente.soloSinProspecto ? ", excepto las que terminaron en prospecto" : ""}. El número es de lo cargado en pantalla; la base borra todas las del rango. No se puede deshacer.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {(pendiente?.tipo === "bloquear" || pendiente?.tipo === "desbloquear") && (
            <div className="space-y-1">
              <Label htmlFor="motivo-bloqueo" className="text-[12px] text-pn-sub">Motivo (opcional)</Label>
              <Textarea id="motivo-bloqueo" rows={2} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ocupado}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={ocupado} onClick={(e) => { e.preventDefault(); void ejecutar(); }}
              className={pendiente?.tipo === "borrar" || pendiente?.tipo === "rango" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}>
              {ocupado && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              {pendiente?.tipo === "bloquear" ? "Bloquear" : pendiente?.tipo === "desbloquear" ? "Desbloquear" : "Borrar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
