// whatsapp-conversation: el bot de WhatsApp (Greky, Railway) manda aquí cada
// conversación cuando queda quieta (el mismo momento del reporte a Telegram) y
// pregunta si un número está bloqueado. Las conversaciones aparecen en
// /app/conversaciones con sus señales de riesgo.
//
// Requiere el script supabase/setup/propuestas/12-conversaciones.sql.
// Autenticación: header X-Agente-Secret igual al secret WHATSAPP_LEAD_SECRET (el
// mismo de whatsapp-lead), comparado en tiempo constante. verify_jwt = false.
//
// Cuerpos aceptados (JSON):
//   { "accion": "registrar", "telefono": "5217771234567", "nombre": "", "resumen": "",
//     "prospecto": false, "mensajes": [{ "role": "user", "content": "...", "at": "ISO-8601" }] }
//   { "accion": "consultar_bloqueo", "telefono": "5217771234567" }  →  { "bloqueado": true|false }
//
// Para pegarla en el editor de Supabase: node scripts/build-chat-prompt.mjs genera
// despliegue/whatsapp-conversation-una-pieza.ts (con riesgo.ts adentro).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { senalesDeTexto } from "../chat-agent/riesgo.ts";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const MAX_MENSAJES = 200;
const MAX_CHARS = 4000;

async function iguales(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

type Entrada = { role: "user" | "assistant"; content: string; at: string; flags: string[] };

function mensajesValidos(raw: unknown): Entrada[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_MENSAJES) return null;
  const out: Entrada[] = [];
  for (const m of raw) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) continue;
    const at = new Date(String(m.at ?? ""));
    if (Number.isNaN(at.getTime())) return null;
    const content = m.content.substring(0, MAX_CHARS);
    out.push({ role: m.role, content, at: at.toISOString(), flags: m.role === "user" ? senalesDeTexto(content) : [] });
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json(405, { error: "Solo POST" });

  const secreto = Deno.env.get("WHATSAPP_LEAD_SECRET") ?? "";
  if (secreto.length < 32) {
    console.error("[whatsapp-conversation] falta WHATSAPP_LEAD_SECRET (mínimo 32 caracteres)");
    return json(503, { error: "Función sin configurar" });
  }
  if (!(await iguales(req.headers.get("x-agente-secret") ?? "", secreto))) return json(401, { error: "No autorizado" });

  const raw = await req.text();
  if (raw.length > 400_000) return json(413, { error: "Cuerpo demasiado grande" });
  let body: Record<string, unknown> | null = null;
  try { body = JSON.parse(raw); } catch { /* abajo responde 422 */ }
  if (!body || typeof body !== "object") return json(422, { error: "JSON inválido" });

  const telefono = String(body.telefono ?? "").replace(/\D/g, "");
  if (telefono.length < 10 || telefono.length > 15) return json(422, { error: "Teléfono inválido" });

  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

  if (body.accion === "consultar_bloqueo") {
    const { data, error } = await db.rpc("chat_block_match", { p_ip: null, p_phones: [telefono], p_emails: [] });
    if (error) {
      console.error("[whatsapp-conversation] chat_block_match:", error.message);
      return json(500, { error: "No se pudo consultar" });
    }
    return json(200, { bloqueado: data === "phone" });
  }

  if (body.accion !== "registrar") return json(422, { error: "accion debe ser registrar o consultar_bloqueo" });
  const mensajes = mensajesValidos(body.mensajes);
  if (!mensajes) return json(422, { error: `mensajes: arreglo de hasta ${MAX_MENSAJES} con role, content y at` });

  const { data, error } = await db.rpc("chat_log_whatsapp", {
    p_phone: telefono,
    p_name: String(body.nombre ?? "").substring(0, 100),
    p_summary: String(body.resumen ?? "").substring(0, 2000),
    p_messages: mensajes,
    p_lead: body.prospecto === true,
  });
  if (error) {
    console.error("[whatsapp-conversation] chat_log_whatsapp:", error.message);
    return json(500, { error: "No se pudo guardar la conversación" });
  }
  const senales = [...new Set(mensajes.flatMap((m) => m.flags))];
  return json(200, { ok: true, id: data, senales });
});
