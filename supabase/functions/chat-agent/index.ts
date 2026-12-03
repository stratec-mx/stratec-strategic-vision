// STRATEC · Agente del chat del sitio (stratecsecurity.com).
// Recibe la conversación (solo texto) y responde con Claude. Si el visitante
// deja sus datos y acepta que lo contacten, el agente usa la herramienta
// registrar_contacto: se guarda el lead en el CRM y llega un aviso a Telegram.
//
// Secrets en Supabase (Edge Functions → Secrets):
//   ANTHROPIC_API_KEY_CHAT_ONLINE_STRATECSECURITY (obligatorio; llave exclusiva del chat)
//     o, si no existe, ANTHROPIC_API_KEY
//   CHAT_MODEL          (opcional; por defecto claude-opus-5-5)
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (los mismos que usa submit-lead)
// "Verify JWT" desactivado: el chat es público; tiene límite por IP.
//
// Registro de conversaciones (script supabase/setup/propuestas/12-conversaciones.sql):
// cada turno se guarda en chat_conversations/chat_messages con IP, navegador,
// página de origen y señales de riesgo (riesgo.ts). Si la IP, un teléfono o un
// correo de la conversación está en chat_blocks, responde un mensaje neutro y no
// llama a Claude. Si el script 12 aún no se corre, el chat funciona igual y solo
// deja un aviso en los logs.
//
// prompt.ts se genera con: node scripts/build-chat-prompt.mjs (no se sube a GitHub).

import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SYSTEM_PROMPT } from "./prompt.ts";
import { contactosEnTexto, historialAlterado, senalesDeTexto, senalesDeVolumen } from "./riesgo.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const SITE = "https://www.stratecsecurity.com";

const MODEL = Deno.env.get("CHAT_MODEL") || "claude-opus-5-5";
// Respaldo del servidor si el modelo declina por seguridad (no existe para Haiku)
const CON_FALLBACK = /^claude-(opus|sonnet|fable)-/.test(MODEL);
/** Modelos que aceptan mensajes con rol "system" dentro de la conversación */
const SYSTEM_EN_CONVERSACION = /^claude-(opus-5|opus-4-8|fable-5|mythos-5|sonnet-5-5|haiku-5-5)/.test(MODEL);

// Límites por IP
const MSG_MAX = 40; // mensajes por hora
const LEAD_MAX = 3; // contactos registrados por hora
const HORA_MS = 60 * 60 * 1000;
// Tope de gasto: mensajes de todo el sitio en 24 h (cada uno cuesta centavos).
// Cambiable sin tocar código con el secret CHAT_TOPE_DIARIO.
const TOPE_DIARIO = Number(Deno.env.get("CHAT_TOPE_DIARIO") ?? "") || 1500;
// Límites de la conversación que manda el navegador
const HIST_MAX = 30;
const CHARS_MSG = 1500;
const VUELTAS_HERRAMIENTA = 3;
/** Lo que ve una persona bloqueada: no dice que está bloqueada ni por qué. */
const MENSAJE_BLOQUEADO = "Gracias por escribir. En este momento no podemos atender su mensaje por este medio.";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Llave propia del chat: su gasto se ve por separado y se puede revocar sin tocar otros servicios
const API_KEY = Deno.env.get("ANTHROPIC_API_KEY_CHAT_ONLINE_STRATECSECURITY") || Deno.env.get("ANTHROPIC_API_KEY") || "";
if (!API_KEY) console.error("[chat-agent] falta el secret ANTHROPIC_API_KEY_CHAT_ONLINE_STRATECSECURITY");
const anthropic = new Anthropic({ apiKey: API_KEY });
const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

const HERRAMIENTAS: Anthropic.Tool[] = [
  {
    name: "registrar_contacto",
    description:
      "Registra al visitante para que un consultor de STRATEC lo contacte. Úsala solo cuando el visitante dio su nombre, un teléfono o un correo, y aceptó expresamente ser contactado. Deja en cadena vacía lo que no haya dicho.",
    strict: true,
    input_schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        nombre: { type: "string", description: "Nombre del visitante" },
        telefono: { type: "string", description: "Teléfono tal como lo escribió, o cadena vacía" },
        correo: { type: "string", description: "Correo electrónico, o cadena vacía" },
        empresa: { type: "string", description: "Empresa o institución, o cadena vacía" },
        ciudad: { type: "string", description: "Ciudad o municipio y estado, o cadena vacía" },
        necesidad: { type: "string", description: "Qué necesita, en una o dos frases" },
        urgencia: { type: "string", description: "Fecha límite o urgencia, o cadena vacía" },
        medio_preferido: { type: "string", enum: ["whatsapp", "llamada", "correo", "sin preferencia"] },
        horario_preferido: { type: "string", description: "Día u horario preferido, o cadena vacía" },
        acepta_contacto: { type: "boolean", description: "true solo si el visitante aceptó expresamente ser contactado" },
      },
      required: [
        "nombre", "telefono", "correo", "empresa", "ciudad", "necesidad",
        "urgencia", "medio_preferido", "horario_preferido", "acepta_contacto",
      ],
    },
  },
];

type Contacto = {
  nombre: string; telefono: string; correo: string; empresa: string; ciudad: string;
  necesidad: string; urgencia: string; medio_preferido: string; horario_preferido: string; acepta_contacto: boolean;
};

// ── Utilidades ──────────────────────────────────────────────────────────────
const esc = (v: unknown, max = 400) =>
  String(v ?? "").substring(0, max).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function waNumber(tel: string): string | null {
  let d = tel.replace(/\D/g, "");
  if (d.length === 10) d = "52" + d;
  else if (d.length === 13 && d.startsWith("521")) d = "52" + d.slice(3);
  return d.length >= 11 && d.length <= 15 ? d : null;
}

function horaCuernavaca(): string {
  return new Date().toLocaleString("es-MX", {
    timeZone: "America/Mexico_City", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
  });
}

async function excedeLimite(ip: string, accion: string, max: number): Promise<boolean> {
  const desde = new Date(Date.now() - HORA_MS).toISOString();
  const { count, error } = await supabase
    .from("rate_limits").select("*", { count: "exact", head: true })
    .eq("ip", ip).eq("action", accion).gte("created_at", desde);
  if (error) {
    console.error("[chat-agent] rate_limits:", error.message);
    return false; // si falla la consulta no se bloquea al visitante
  }
  if ((count ?? 0) >= max) return true;
  await supabase.from("rate_limits").insert({ ip, action: accion });
  return false;
}

/** true si el sitio ya llegó al tope de mensajes de las últimas 24 h (todas las conexiones). */
async function topeDiarioAlcanzado(): Promise<boolean> {
  const desde = new Date(Date.now() - 24 * HORA_MS).toISOString();
  const { count, error } = await supabase
    .from("rate_limits").select("*", { count: "exact", head: true })
    .eq("action", "chat_message").gte("created_at", desde);
  if (error) return false;
  return (count ?? 0) > TOPE_DIARIO;
}

/** Valida los datos, guarda el lead y avisa a Telegram. Devuelve el texto del tool_result. */
type Registro = { ok: boolean; texto: string; leadId?: string; nombre?: string; telefono?: string; correo?: string };

async function registrarContacto(c: Contacto, ip: string, conversacion: string): Promise<Registro> {
  const nombre = (c.nombre || "").trim();
  const tel = (c.telefono || "").trim();
  const correo = (c.correo || "").trim();
  const telOk = tel.replace(/\D/g, "").length >= 10;
  const correoOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo);
  if (!c.acepta_contacto) return { ok: false, texto: "Falta que el visitante acepte expresamente ser contactado." };
  if (!nombre) return { ok: false, texto: "Falta el nombre del visitante." };
  if (!telOk && !correoOk) return { ok: false, texto: "Falta un teléfono de 10 dígitos o un correo válido." };
  if (await excedeLimite(ip, "chat_lead", LEAD_MAX)) {
    return { ok: false, texto: "Ya se registraron varios contactos desde esta conexión. Pide al visitante que escriba a contacto@stratecsecurity.com." };
  }

  const notas = [
    "Chat del sitio · pidió que lo contacten",
    `Necesidad: ${c.necesidad}`,
    c.urgencia ? `Urgencia: ${c.urgencia}` : null,
    c.ciudad ? `Ciudad: ${c.ciudad}` : null,
    `Prefiere: ${c.medio_preferido}${c.horario_preferido ? ` · ${c.horario_preferido}` : ""}`,
    "",
    "Conversación:",
    conversacion,
  ].filter((l) => l !== null).join("\n").substring(0, 1900);

  const { data, error } = await supabase.from("leads").insert({
    full_name: nombre.substring(0, 100),
    // leads.email es obligatorio en el formulario; si solo dio teléfono queda vacío
    email: correoOk ? correo.substring(0, 255) : null,
    phone: telOk ? tel.substring(0, 40) : null,
    organization: (c.empresa || "No indicada").substring(0, 150),
    notes: notas,
    source: "web",
    status: "new",
  }).select("id").single();
  if (error) {
    console.error("[chat-agent] insert lead:", error.message);
    return { ok: false, texto: "No se pudo guardar el contacto por un problema técnico. Pide al visitante que escriba a contacto@stratecsecurity.com o por WhatsApp al +52 220 648 8688." };
  }

  await avisarTelegram(c, nombre, telOk ? tel : "", correoOk ? correo : "");
  return {
    ok: true, texto: "Contacto registrado. Un consultor lo contactará en horario hábil.",
    leadId: (data as { id?: string } | null)?.id, nombre, telefono: telOk ? tel : undefined, correo: correoOk ? correo : undefined,
  };
}

async function avisarTelegram(c: Contacto, nombre: string, tel: string, correo: string) {
  const token = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const chatId = Deno.env.get("TELEGRAM_CHAT_ID");
  if (!token || !chatId) return;
  const linea = (k: string, v: string) => (v ? `${k}: ${esc(v)}\n` : "");
  const texto =
    `💬 <b>Nuevo contacto desde el chat del sitio</b>\n⭐ <b>Pidió que lo contacten</b>\n\n` +
    `👤 <b>Contacto</b>\n` +
    linea("Nombre", nombre) + linea("Empresa", c.empresa) + linea("Ciudad", c.ciudad) +
    linea("Teléfono", tel) + linea("Correo", correo) +
    `\n📋 <b>Necesidad</b>\n${esc(c.necesidad, 600)}\n` +
    (c.urgencia ? `\n⏱️ Urgencia: ${esc(c.urgencia)}\n` : "") +
    `\n📞 Prefiere: ${esc(c.medio_preferido)}${c.horario_preferido ? ` · ${esc(c.horario_preferido)}` : ""}\n` +
    `🕐 ${esc(horaCuernavaca())}\n\n👉 <b>Siguiente paso:</b> Contáctalo por el medio que prefirió.`;

  const saludo = `Hola ${nombre.split(" ")[0]}, te escribe STRATEC Security. Nos dejaste tus datos en el chat de stratecsecurity.com. ¿Te parece si platicamos sobre lo que necesitas?`;
  const fila1: { text: string; url: string }[] = [];
  const wa = tel ? waNumber(tel) : null;
  if (wa) fila1.push({ text: "💬 WhatsApp al cliente", url: `https://wa.me/${wa}?text=${encodeURIComponent(saludo)}` });
  if (correo) fila1.push({ text: "✉️ Responder por correo", url: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(correo)}&su=${encodeURIComponent("Tu consulta a STRATEC Security")}` });
  const botones = [fila1, [{ text: "📂 Ver en el panel", url: `${SITE}/app/leads` }]].filter((f) => f.length);

  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: texto, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: { inline_keyboard: botones } }),
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) console.warn("[chat-agent] Telegram", r.status, (await r.text()).substring(0, 200));
  } catch (e) {
    console.warn("[chat-agent] Telegram falló:", (e as Error).message);
  }
}

// ── Registro de conversaciones y bloqueos ──────────────────────────────────
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let avisoSinTablas = false;
const faltaScript12 = (e: { code?: string; message?: string } | null) => {
  if (!e) return false;
  const falta = e.code === "PGRST202" || e.code === "42883" || e.code === "42P01" || e.code === "PGRST205";
  if (falta && !avisoSinTablas) {
    avisoSinTablas = true;
    console.warn("[chat-agent] sin registro de conversaciones: falta correr 12-conversaciones.sql");
  }
  return falta;
};

async function sha256(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Clave de la conversación: el id de la ventana del chat o, si no viene (versión vieja del sitio), una huella. */
async function claveDeConversacion(sessionId: unknown, ip: string, primerMensaje: string): Promise<string> {
  if (typeof sessionId === "string" && UUID.test(sessionId)) return sessionId.toLowerCase();
  return "h:" + (await sha256(`${ip}|${primerMensaje}`)).substring(0, 40);
}

/** Tipo de bloqueo que aplica ('ip' | 'phone' | 'email') o null. Si la consulta falla, no bloquea. */
async function bloqueoQueAplica(ip: string, textosDelVisitante: string[]): Promise<string | null> {
  const { telefonos, correos } = contactosEnTexto(textosDelVisitante.join("\n"));
  const { data, error } = await supabase.rpc("chat_block_match", { p_ip: ip, p_phones: telefonos, p_emails: correos });
  if (error) {
    if (!faltaScript12(error)) console.error("[chat-agent] chat_block_match:", error.message);
    return null;
  }
  return (data as string | null) ?? null;
}

type Actividad = { mensajes_hora: number; conversaciones_dia: number; respuestas: string[] | null };
async function actividad(ip: string, clave: string): Promise<Actividad | null> {
  const { data, error } = await supabase.rpc("chat_activity", { p_ip: ip, p_key: clave });
  if (error) {
    if (!faltaScript12(error)) console.error("[chat-agent] chat_activity:", error.message);
    return null;
  }
  return ((data as Actividad[] | null) ?? [])[0] ?? null;
}

type Turno = {
  clave: string; ip: string; userAgent: string; pagina: string;
  mensaje: string; respuesta: string; senales: string[]; bloqueado?: boolean; registro?: Registro | null;
};
async function guardarTurno(t: Turno) {
  const { error } = await supabase.rpc("chat_log_turn", {
    p_channel: "web", p_key: t.clave, p_ip: t.ip === "unknown" ? null : t.ip, p_user_agent: t.userAgent || null,
    p_page: t.pagina || null, p_user: t.mensaje, p_reply: t.respuesta, p_flags: t.senales,
    p_lead: t.registro?.leadId ?? null, p_phone: t.registro?.telefono ?? null, p_email: t.registro?.correo ?? null,
    p_name: t.registro?.nombre ?? null, p_blocked: !!t.bloqueado,
  });
  if (error && !faltaScript12(error)) console.error("[chat-agent] chat_log_turn:", error.message);
}

/** Página del sitio donde está abierta la ventana (solo la ruta). */
function paginaDe(v: unknown): string {
  return typeof v === "string" && /^\/[\w\-/.%]*$/.test(v) ? v.substring(0, 200) : "";
}

/** Historial del navegador → mensajes de texto válidos para la API. */
function limpiarHistorial(raw: unknown): Anthropic.MessageParam[] | null {
  if (!Array.isArray(raw)) return null;
  const msgs = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-HIST_MAX)
    .map((m) => ({ role: m.role as "user" | "assistant", content: String(m.content).substring(0, CHARS_MSG) }));
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return null;
  return msgs;
}

const textoDe = (content: Anthropic.ContentBlock[]) =>
  content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("\n").trim();

// ── Función ────────────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const body = await req.json().catch(() => null);
  const historial = limpiarHistorial(body?.messages);
  if (!historial) return json({ error: "Conversación inválida" }, 400);
  if (body?.honeypot) return json({ reply: "Gracias." });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? req.headers.get("x-real-ip") ?? "unknown";
  if (await excedeLimite(ip, "chat_message", MSG_MAX)) {
    return json({ reply: "Hemos recibido muchos mensajes desde su conexión. Por favor escríbanos por WhatsApp al +52 220 648 8688 o a contacto@stratecsecurity.com." });
  }
  if (await topeDiarioAlcanzado()) {
    console.error("[chat-agent] tope diario de mensajes alcanzado");
    return json({ reply: "En este momento el asistente no está disponible. Por favor escríbanos por WhatsApp al +52 220 648 8688 o a contacto@stratecsecurity.com, o agende en https://www.stratecsecurity.com/schedule" });
  }

  // Registro de la conversación y señales de riesgo
  const delVisitante = historial.filter((m) => m.role === "user").map((m) => String(m.content));
  const ultimo = delVisitante[delVisitante.length - 1];
  const clave = await claveDeConversacion(body?.session_id, ip, delVisitante[0]);
  const base = { clave, ip, userAgent: (req.headers.get("user-agent") ?? "").substring(0, 300), pagina: paginaDe(body?.page), mensaje: ultimo };
  const [bloqueo, act] = await Promise.all([bloqueoQueAplica(ip, delVisitante), actividad(ip, clave)]);
  const senales = new Set<string>(senalesDeTexto(ultimo));
  if (act) {
    for (const s of senalesDeVolumen(act.mensajes_hora, act.conversaciones_dia)) senales.add(s);
    // Conversación ya guardada: las respuestas que manda el navegador deben ser las que dio el servidor
    const delAsistente = historial.filter((m) => m.role === "assistant").map((m) => String(m.content));
    if (act.respuestas && historialAlterado(delAsistente, act.respuestas.map((r) => r.substring(0, CHARS_MSG)))) senales.add("historial_alterado");
  }
  if (bloqueo) {
    await guardarTurno({ ...base, respuesta: MENSAJE_BLOQUEADO, senales: [...senales], bloqueado: true });
    return json({ reply: MENSAJE_BLOQUEADO });
  }
  let registro: Registro | null = null;
  const responder = async (respuesta: string, extra: Record<string, unknown> = {}) => {
    await guardarTurno({ ...base, respuesta, senales: [...senales], registro });
    return json({ reply: respuesta, ...extra });
  };

  // La hora va en un mensaje del sistema al final: el prompt grande queda fijo y en caché.
  // Los mensajes con rol "system" dentro de la conversación solo los aceptan algunos
  // modelos (Opus 5/5.5, Opus 4.8, Fable, Mythos, Sonnet 5.5, Haiku 5.5). Con otro
  // CHAT_MODEL, la hora va como nota al final del último mensaje del visitante.
  const hora = `Fecha y hora actual en Cuernavaca: ${horaCuernavaca()}.`;
  const messages: Anthropic.MessageParam[] = SYSTEM_EN_CONVERSACION
    ? [...historial, { role: "system", content: hora } as unknown as Anthropic.MessageParam]
    : historial.map((m, i) =>
        i === historial.length - 1 && typeof m.content === "string" ? { ...m, content: `${m.content}\n\n[${hora}]` } : m,
      );
  const conversacion = historial.slice(-8).map((m) => `${m.role === "user" ? "Visitante" : "Agente"}: ${m.content}`).join("\n");

  let registrado = false;
  try {
    for (let vuelta = 0; vuelta <= VUELTAS_HERRAMIENTA; vuelta++) {
      const params = {
        model: MODEL,
        max_tokens: 4000,
        // Chat: esfuerzo bajo (respuestas rápidas); el pensamiento no se muestra
        output_config: { effort: "low" },
        system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral", ttl: "1h" } }],
        tools: HERRAMIENTAS,
        messages,
        ...(CON_FALLBACK ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
      };
      const res = (await anthropic.beta.messages.create(params as never)) as unknown as Anthropic.Message;

      if (res.stop_reason === "refusal") {
        return await responder("Prefiero que este tema lo vea directamente un consultor. Puede escribirnos por WhatsApp al +52 220 648 8688 o a contacto@stratecsecurity.com.");
      }
      if (res.stop_reason !== "tool_use") {
        return await responder(textoDe(res.content) || "¿Me lo puede escribir de otra forma?", { registrado });
      }

      // Ejecutar las herramientas y devolver todos los resultados en un solo mensaje
      messages.push({ role: "assistant", content: res.content as unknown as Anthropic.ContentBlockParam[] });
      const resultados: Anthropic.ToolResultBlockParam[] = [];
      for (const b of res.content) {
        if (b.type !== "tool_use") continue;
        if (b.name !== "registrar_contacto" || registrado) {
          resultados.push({ type: "tool_result", tool_use_id: b.id, content: "El contacto ya fue registrado en esta conversación.", is_error: true });
          continue;
        }
        const r = await registrarContacto(b.input as Contacto, ip, conversacion);
        registrado = registrado || r.ok;
        if (r.ok) registro = r;
        resultados.push({ type: "tool_result", tool_use_id: b.id, content: r.texto, is_error: !r.ok });
      }
      messages.push({ role: "user", content: resultados });
    }
    return await responder("Gracias. ¿Hay algo más en lo que le pueda ayudar?", { registrado });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) console.error("[chat-agent] límite de la API de Anthropic");
    else if (err instanceof Anthropic.APIError) console.error(`[chat-agent] API ${err.status}:`, err.message);
    else console.error("[chat-agent] error:", err);
    return await responder("Tengo un problema técnico en este momento. Por favor escríbanos por WhatsApp al +52 220 648 8688 o a contacto@stratecsecurity.com.", { error: true });
  }
});
