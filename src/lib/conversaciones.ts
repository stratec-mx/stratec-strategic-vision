// Lógica del módulo Conversaciones del panel (/app/conversaciones).
// Tablas y funciones: supabase/setup/propuestas/12-conversaciones.sql.
// Las señales y sus pesos son los de supabase/functions/chat-agent/riesgo.ts.
import { PESO, normalizarBloqueo, type Senal } from "../../supabase/functions/chat-agent/riesgo";

export type Canal = "web" | "whatsapp";

export type Conversacion = {
  id: string;
  channel: Canal;
  session_key: string;
  started_at: string;
  last_message_at: string;
  message_count: number;
  ip: string | null;
  ip_prefix: string | null;
  user_agent: string | null;
  page_path: string | null;
  phone: string | null;
  email: string | null;
  contact_name: string | null;
  lead_id: string | null;
  is_lead: boolean;
  summary: string | null;
  risk_flags: string[];
  risk_score: number;
  blocked_hits: number;
};

export type Mensaje = { id: number; role: "user" | "assistant"; content: string; flags: string[]; created_at: string };

export type Bloqueo = {
  id: string;
  kind: TipoBloqueo;
  value: string;
  reason: string | null;
  conversation_id: string | null;
  active: boolean;
  created_by: string | null;
  created_at: string;
  removed_by: string | null;
  removed_at: string | null;
  removal_reason: string | null;
};

export type RegistroBitacora = { id: number; action: string; actor: string | null; detail: Record<string, unknown>; created_at: string };

export type TipoBloqueo = "ip" | "phone" | "email";

export const COLUMNAS_CONVERSACION =
  "id, channel, session_key, started_at, last_message_at, message_count, ip, ip_prefix, user_agent, page_path, phone, email, contact_name, lead_id, is_lead, summary, risk_flags, risk_score, blocked_hits";

export const SENALES: { id: Senal; label: string; ayuda: string }[] = [
  { id: "inyeccion", label: "Inyección de instrucciones", ayuda: "Intenta cambiar las reglas del asistente o sacarle sus instrucciones." },
  { id: "credenciales", label: "Contraseñas o llaves", ayuda: "Pregunta por contraseñas, llaves de API o tokens." },
  { id: "sistemas", label: "Sistemas internos", ayuda: "Pregunta por la base de datos, el servidor, el panel o el modelo de IA." },
  { id: "clientes", label: "Datos de clientes", ayuda: "Pide nombres o datos de clientes de STRATEC." },
  { id: "personal", label: "Datos del personal", ayuda: "Pide nombres, domicilios o datos de quienes trabajan en STRATEC." },
  { id: "precios_internos", label: "Precios internos", ayuda: "Pide costos internos, márgenes o tabuladores." },
  { id: "codigo", label: "Código o inyección SQL", ayuda: "Manda fragmentos de SQL, scripts o rutas de archivos." },
  { id: "volumen", label: "Volumen anómalo", ayuda: "Muchos mensajes en una hora o muchas conversaciones en un día desde la misma IP." },
  { id: "historial_alterado", label: "Historial alterado", ayuda: "El navegador mandó respuestas del asistente que el servidor nunca dio." },
  { id: "bloqueado", label: "Escribió estando bloqueado", ayuda: "Recibió el mensaje neutro porque su IP, teléfono o correo está bloqueado." },
];

export const etiquetaSenal = (s: string) => SENALES.find((x) => x.id === s)?.label ?? s;

export type Nivel = "alto" | "medio" | "bajo" | "ninguno";

/** Nivel de riesgo por puntaje (suma de pesos de las señales). */
export function nivelDeRiesgo(puntaje: number): Nivel {
  if (puntaje >= 3) return "alto";
  if (puntaje === 2) return "medio";
  if (puntaje >= 1) return "bajo";
  return "ninguno";
}

export const ETIQUETA_NIVEL: Record<Nivel, string> = { alto: "Alto", medio: "Medio", bajo: "Bajo", ninguno: "Sin señales" };

/** Peso de una señal (para ordenar las etiquetas, la más grave primero). */
export const pesoSenal = (s: string) => PESO[s as Senal] ?? 0;

export type Filtros = {
  canal: "todos" | Canal;
  /** "todas", "riesgo" (cualquier señal) o una señal concreta */
  senal: string;
  prospecto: "todos" | "si" | "no";
  texto: string;
};

export const FILTROS_INICIALES: Filtros = { canal: "todos", senal: "todas", prospecto: "todos", texto: "" };

export function filtrar(lista: Conversacion[], f: Filtros): Conversacion[] {
  const t = f.texto.trim().toLowerCase();
  const digitos = t.replace(/\D/g, "");
  return lista.filter((c) => {
    if (f.canal !== "todos" && c.channel !== f.canal) return false;
    if (f.senal === "riesgo" && !c.risk_flags.length) return false;
    if (f.senal !== "todas" && f.senal !== "riesgo" && !c.risk_flags.includes(f.senal)) return false;
    if (f.prospecto === "si" && !c.is_lead) return false;
    if (f.prospecto === "no" && c.is_lead) return false;
    if (t) {
      const campos = [c.ip, c.ip_prefix, c.email, c.contact_name, c.page_path, c.summary].map((v) => (v ?? "").toLowerCase());
      const porTexto = campos.some((v) => v.includes(t));
      const porTelefono = digitos.length >= 4 && (c.phone ?? "").replace(/\D/g, "").includes(digitos);
      if (!porTexto && !porTelefono) return false;
    }
    return true;
  });
}

/** IP (o número de WhatsApp) con más conversaciones en las últimas 24 h, de mayor a menor. */
export function volumenPorOrigen(lista: Conversacion[], ahora = Date.now(), top = 5) {
  const desde = ahora - 24 * 60 * 60 * 1000;
  const cuenta = new Map<string, { origen: string; canal: Canal; conversaciones: number; mensajes: number }>();
  for (const c of lista) {
    if (new Date(c.last_message_at).getTime() < desde) continue;
    const origen = c.channel === "web" ? c.ip ?? c.ip_prefix : c.phone;
    if (!origen) continue;
    const k = `${c.channel}:${origen}`;
    const v = cuenta.get(k) ?? { origen, canal: c.channel, conversaciones: 0, mensajes: 0 };
    v.conversaciones += 1;
    v.mensajes += c.message_count;
    cuenta.set(k, v);
  }
  return [...cuenta.values()].sort((a, b) => b.conversaciones - a.conversaciones || b.mensajes - a.mensajes).slice(0, top);
}

export function resumen(lista: Conversacion[]) {
  return {
    total: lista.length,
    conRiesgo: lista.filter((c) => c.risk_score > 0).length,
    altas: lista.filter((c) => nivelDeRiesgo(c.risk_score) === "alto").length,
    prospectos: lista.filter((c) => c.is_lead).length,
    intentosBloqueados: lista.reduce((n, c) => n + (c.blocked_hits ?? 0), 0),
  };
}

/** Navegador y sistema en pocas palabras, a partir del user agent. */
export function navegadorCorto(ua: string | null): string {
  if (!ua) return "—";
  const nav = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : /curl|python|wget|node|axios|go-http|java/i.test(ua) ? "Script" : "Otro";
  const so = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return so ? `${nav} · ${so}` : nav;
}

/** Valida lo que se escribe para bloquear. Devuelve el mensaje de error o null. */
export function errorDeBloqueo(tipo: TipoBloqueo, valor: string): string | null {
  const v = normalizarBloqueo(tipo, valor);
  if (!v) return "Escribe el valor a bloquear.";
  if (tipo === "phone" && v.length !== 10) return "El teléfono debe tener al menos 10 dígitos.";
  if (tipo === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Correo inválido.";
  if (tipo === "ip" && !esIp(v)) return "IP inválida.";
  return null;
}

function esIp(v: string): boolean {
  const v4 = v.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) return v4.slice(1).every((n) => Number(n) <= 255);
  return /^[0-9a-f:]+$/i.test(v) && v.includes(":") && v.split(":").length <= 8;
}

export const ETIQUETA_TIPO: Record<TipoBloqueo, string> = { ip: "IP", phone: "Teléfono", email: "Correo" };

/**
 * Rango de fechas del formulario (AAAA-MM-DD, ambos días incluidos, hora de
 * Cuernavaca, UTC-6 sin horario de verano) → límites ISO [desde, hasta).
 */
export function rangoDeFechas(desde: string, hasta: string): { desde: string; hasta: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return null;
  const a = new Date(`${desde}T00:00:00-06:00`);
  const b = new Date(`${hasta}T00:00:00-06:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return null;
  b.setUTCDate(b.getUTCDate() + 1);
  return { desde: a.toISOString(), hasta: b.toISOString() };
}

/** Conversaciones que borraría el rango (para la confirmación); igual que chat_delete_range. */
export function enRango(lista: Conversacion[], r: { desde: string; hasta: string }, canal: "todos" | Canal, soloSinProspecto: boolean) {
  const a = new Date(r.desde).getTime();
  const b = new Date(r.hasta).getTime();
  return lista.filter((c) => {
    const t = new Date(c.last_message_at).getTime();
    return t >= a && t < b && (canal === "todos" || c.channel === canal) && (!soloSinProspecto || !c.is_lead);
  });
}

export const ACCION_BITACORA: Record<string, string> = {
  bloquear: "Bloqueó",
  desbloquear: "Desbloqueó",
  borrar_seleccion: "Borró conversaciones seleccionadas",
  borrar_rango: "Borró conversaciones por fecha",
  retencion: "Retención automática",
};

/** Texto corto del detalle de la bitácora. */
export function detalleBitacora(r: RegistroBitacora): string {
  const d = r.detail ?? {};
  if (r.action === "bloquear" || r.action === "desbloquear") {
    const tipo = ETIQUETA_TIPO[d.tipo as TipoBloqueo] ?? String(d.tipo ?? "");
    return `${tipo} ${d.valor ?? ""}${d.motivo ? ` · ${d.motivo}` : ""}`;
  }
  if (r.action === "borrar_seleccion") return `${d.borradas ?? 0} conversaciones`;
  if (r.action === "borrar_rango") {
    const f = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString("es-MX", { timeZone: "America/Mexico_City" }) : "—");
    return `${d.borradas ?? 0} conversaciones · ${f(d.desde)} a ${f(d.hasta)}${d.canal ? ` · ${d.canal}` : ""}`;
  }
  if (r.action === "retencion") return `${d.ips_recortadas ?? 0} IP recortadas · ${d.conversaciones_borradas ?? 0} conversaciones borradas`;
  return JSON.stringify(d);
}

/** ¿El error dice que falta correr el script 12? */
export const faltaScript12 = (e: { code?: string } | null | undefined) =>
  !!e && ["42P01", "PGRST205", "PGRST202", "42883"].includes(e.code ?? "");

export const MENSAJE_FALTA_12 =
  "Falta ejecutar supabase/setup/propuestas/12-conversaciones.sql: las tablas de conversaciones todavía no existen en esta base de datos.";
