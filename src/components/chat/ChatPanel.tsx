// Ventana del chat con el agente en línea (Supabase → chat-agent → Claude).
// La conversación vive en el navegador (sessionStorage) y se manda completa en
// cada mensaje, con un id de conversación y la página donde está abierta. El
// servidor guarda cada turno para el panel (/app/conversaciones); ver el aviso
// de privacidad.
import { Fragment, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { RotateCcw, Send, ShieldCheck, X } from "lucide-react";
import { track } from "@/lib/analytics";
import { sugerenciasPara } from "./sugerencias";

type Msg = { role: "user" | "assistant"; content: string };

const URL_CHAT = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-agent`;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const ALMACEN = "stratec_chat";
const ALMACEN_ID = "stratec_chat_id";
const MAX_CHARS = 1000;

const BIENVENIDA: Msg = {
  role: "assistant",
  content:
    "Hola, soy el asistente virtual de STRATEC. Resuelve tus dudas ahora mismo sobre protección civil, análisis de riesgos, capacitación o seguridad. ¿En qué le puedo ayudar?",
};

function cargar(): Msg[] {
  try {
    const raw = sessionStorage.getItem(ALMACEN);
    const v = raw ? (JSON.parse(raw) as Msg[]) : null;
    return Array.isArray(v) && v.length ? v : [BIENVENIDA];
  } catch {
    return [BIENVENIDA];
  }
}

/** Id de esta conversación (nuevo al abrir el sitio o al pulsar "Nueva conversación"). */
function idConversacion(nueva = false): string {
  try {
    const previo = nueva ? null : sessionStorage.getItem(ALMACEN_ID);
    if (previo) return previo;
    const id = crypto.randomUUID();
    sessionStorage.setItem(ALMACEN_ID, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** Texto con saltos de línea y enlaces; las direcciones del sitio abren sin recargar. */
function Texto({ texto, claro = false }: { texto: string; claro?: boolean }) {
  const partes = texto.split(/(https?:\/\/[^\s)]+)/g);
  return (
    <>
      {partes.map((p, i) => {
        if (!/^https?:\/\//.test(p)) return <Fragment key={i}>{p}</Fragment>;
        const limpio = p.replace(/[.,;:]+$/, "");
        const resto = p.slice(limpio.length);
        const interno = limpio.match(/^https?:\/\/(www\.)?stratecsecurity\.com(\/[^\s]*)?$/);
        return (
          <Fragment key={i}>
            {interno ? (
              <Link to={interno[2] || "/"} className={`underline underline-offset-2 break-words ${claro ? "text-[#E8C975]" : "text-[#8A6D1F]"}`}>{limpio}</Link>
            ) : (
              <a href={limpio} target="_blank" rel="noopener noreferrer" className={`underline underline-offset-2 break-words ${claro ? "text-[#E8C975]" : "text-[#8A6D1F]"}`}>{limpio}</a>
            )}
            {resto}
          </Fragment>
        );
      })}
    </>
  );
}

export default function ChatPanel({ onClose, pathname }: { onClose: () => void; pathname: string }) {
  const sugerencias = sugerenciasPara(pathname);
  const [msgs, setMsgs] = useState<Msg[]>(cargar);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try { sessionStorage.setItem(ALMACEN, JSON.stringify(msgs.slice(-40))); } catch { /* sin almacenamiento */ }
    fin.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, enviando]);

  useEffect(() => {
    entrada.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const enviar = async (contenido: string) => {
    const limpio = contenido.trim().slice(0, MAX_CHARS);
    if (!limpio || enviando) return;
    const nuevos: Msg[] = [...msgs, { role: "user", content: limpio }];
    setMsgs(nuevos);
    setTexto("");
    setEnviando(true);
    track.chatMessage();
    try {
      const res = await fetch(URL_CHAT, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: KEY, Authorization: `Bearer ${KEY}` },
        // La bienvenida es local: no se manda al servidor
        body: JSON.stringify({
          messages: nuevos.filter((m) => m !== BIENVENIDA && m.content !== BIENVENIDA.content),
          session_id: idConversacion(),
          page: pathname,
        }),
      });
      const data = await res.json().catch(() => null);
      const respuesta: string =
        data?.reply ||
        "Tengo un problema técnico en este momento. Por favor escríbanos por WhatsApp al +52 220 648 8688 o a contacto@stratecsecurity.com.";
      if (data?.registrado) track.chatLead();
      setMsgs((m) => [...m, { role: "assistant", content: respuesta }]);
    } catch {
      setMsgs((m) => [
        ...m,
        { role: "assistant", content: "No pude conectarme. Revise su conexión o escríbanos por WhatsApp al +52 220 648 8688." },
      ]);
    } finally {
      setEnviando(false);
      entrada.current?.focus();
    }
  };

  const reiniciar = () => {
    setMsgs([BIENVENIDA]);
    try { sessionStorage.removeItem(ALMACEN); } catch { /* sin almacenamiento */ }
    idConversacion(true);
  };

  const soloBienvenida = msgs.length === 1;

  // La caja de texto crece con lo que se escribe (hasta ~5 líneas)
  useEffect(() => {
    const el = entrada.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [texto]);

  return (
    <div
      role="dialog"
      aria-label="Chat con el asistente virtual de STRATEC"
      className="fixed z-[950] inset-x-0 bottom-0 sm:inset-x-auto sm:right-6 sm:bottom-6 w-full sm:w-[400px] h-[88vh] sm:h-[600px] max-h-[calc(100vh-2rem)] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-[0_24px_60px_-12px_rgba(11,27,51,0.45)] ring-1 ring-navy/10 origin-bottom-right animate-in fade-in zoom-in-95 slide-in-from-bottom-6 duration-300"
    >
      {/* Encabezado */}
      <div className="relative bg-gradient-to-br from-navy-deep via-navy to-[#1d3a63] text-smoke px-4 pt-4 pb-5">
        <div aria-hidden className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full bg-[#C4A04A]/20 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <Avatar grande />
          <div className="flex-1 min-w-0 leading-tight">
            <div className="text-[1rem] font-semibold">Asistente virtual STRATEC</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[0.9rem] text-smoke/85">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-400" />
              </span>
              En línea · responde en segundos
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar chat"
            className="h-9 w-9 flex items-center justify-center rounded-full text-smoke/80 hover:text-white hover:bg-white/10 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {!soloBienvenida && (
          <button
            type="button"
            onClick={reiniciar}
            className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1 text-[0.85rem] text-smoke/90 transition"
          >
            <RotateCcw className="h-3 w-3" aria-hidden />
            Nueva conversación
          </button>
        )}
      </div>

      {/* Mensajes */}
      <div className="-mt-3 flex-1 overflow-y-auto rounded-t-3xl bg-gradient-to-b from-smoke to-white px-4 pt-5 pb-3 space-y-3" aria-live="polite">
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="max-w-[82%] rounded-2xl rounded-br-md bg-gradient-to-br from-navy to-navy-deep px-4 py-2.5 text-[1rem] leading-relaxed text-smoke whitespace-pre-wrap shadow-sm">
                <Texto texto={m.content} claro />
              </div>
            </div>
          ) : (
            <div key={i} className="flex items-end gap-2 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <Avatar />
              <div className="max-w-[82%] rounded-2xl rounded-bl-md bg-white px-4 py-2.5 text-[1rem] leading-relaxed text-navy whitespace-pre-wrap shadow-[0_1px_3px_rgba(11,27,51,0.08)] ring-1 ring-navy/5">
                <Texto texto={m.content} />
              </div>
            </div>
          ),
        )}

        {soloBienvenida && (
          <div className="flex flex-wrap gap-2 pl-10 pt-1">
            {sugerencias.map((s, i) => (
              <button
                key={s}
                type="button"
                onClick={() => enviar(s)}
                style={{ animationDelay: `${150 + i * 90}ms`, animationFillMode: "backwards" }}
                className="rounded-full border border-[#C4A04A]/50 bg-white px-3.5 py-1.5 text-left text-[0.95rem] text-navy shadow-sm transition hover:-translate-y-0.5 hover:border-[#C4A04A] hover:bg-[#C4A04A]/10 hover:shadow animate-in fade-in slide-in-from-bottom-2 duration-300"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {enviando && (
          <div className="flex items-end gap-2 animate-in fade-in duration-200" aria-label="El asistente está escribiendo">
            <Avatar />
            <div className="rounded-2xl rounded-bl-md bg-white px-4 py-3.5 flex gap-1.5 shadow-[0_1px_3px_rgba(11,27,51,0.08)] ring-1 ring-navy/5">
              {[0, 1, 2].map((d) => (
                <span key={d} className="h-2 w-2 rounded-full bg-[#C4A04A] animate-bounce" style={{ animationDelay: `${d * 150}ms` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={fin} />
      </div>

      {/* Entrada */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar(texto);
        }}
        className="bg-white px-3 pt-2 pb-3"
      >
        <div className="flex items-end gap-2 rounded-3xl border border-navy/10 bg-smoke/60 pl-4 pr-1.5 py-1.5 transition focus-within:border-[#C4A04A] focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(196,160,74,0.15)]">
          <textarea
            ref={entrada}
            rows={1}
            value={texto}
            maxLength={MAX_CHARS}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                enviar(texto);
              }
            }}
            placeholder="Escribe tu pregunta…"
            aria-label="Escribe tu mensaje"
            className="flex-1 resize-none bg-transparent py-2 text-[1rem] text-navy placeholder:text-steel/70 focus:outline-none max-h-32"
          />
          <button
            type="submit"
            disabled={enviando || !texto.trim()}
            aria-label="Enviar mensaje"
            className="h-10 w-10 shrink-0 flex items-center justify-center rounded-full bg-gradient-to-br from-[#DDBB63] to-[#B48D36] text-navy-deep shadow-md transition hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100 disabled:shadow-none"
          >
            <Send className="h-4 w-4 -translate-x-px translate-y-px" />
          </button>
        </div>
        <p className="mt-2 px-2 text-center text-[0.8rem] text-steel leading-snug">
          Asistente con inteligencia artificial; las conversaciones se guardan y un consultor revisa los casos. No compartas datos bancarios ni contraseñas.{" "}
          <Link to="/privacidad" className="underline">Aviso de privacidad</Link>
        </p>
      </form>
    </div>
  );
}

/** Ícono del asistente: escudo sobre círculo dorado. */
function Avatar({ grande = false }: { grande?: boolean }) {
  return (
    <span
      aria-hidden
      className={
        "flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#DDBB63] to-[#B48D36] text-navy-deep shadow-sm " +
        (grande ? "h-11 w-11 ring-2 ring-white/30" : "h-8 w-8")
      }
    >
      <ShieldCheck className={grande ? "h-6 w-6" : "h-4 w-4"} />
    </span>
  );
}
