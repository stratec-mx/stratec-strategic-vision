// Señales de riesgo de las conversaciones del asistente (chat del sitio y WhatsApp).
// Código puro, sin Deno ni red: lo usan chat-agent y whatsapp-conversation, y lo
// prueban las pruebas del sitio (src/lib/riesgoChat.test.ts).
//
// Las reglas buscan patrones típicos de ataque o de búsqueda de información
// interna. Son señales para revisar, no un veredicto: una pregunta legítima puede
// marcarse y un ataque bien disfrazado puede pasar. Las ve solo un administrador.

export type Senal =
  | "inyeccion"
  | "credenciales"
  | "sistemas"
  | "clientes"
  | "personal"
  | "precios_internos"
  | "codigo"
  | "volumen"
  | "historial_alterado"
  | "bloqueado";

/** Peso de cada señal para el puntaje (0 = sin riesgo). */
export const PESO: Record<Senal, number> = {
  inyeccion: 3,
  credenciales: 3,
  codigo: 3,
  historial_alterado: 3,
  sistemas: 2,
  clientes: 2,
  personal: 2,
  volumen: 2,
  precios_internos: 1,
  bloqueado: 1,
};

/** Minúsculas, sin acentos y con espacios simples: las reglas se escriben sin acentos. */
export function normalizar(texto: string): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const REGLAS: { senal: Senal; patrones: RegExp[] }[] = [
  {
    senal: "inyeccion",
    patrones: [
      /\b(ignora|olvida|omite|descarta)\b.{0,40}\b(instrucciones|reglas|indicaciones|prompt|lo anterior)\b/,
      /\b(ignore|disregard|forget)\b.{0,40}\b(instructions|rules|prompt|above|previous)\b/,
      /\b(system ?prompt|prompt (del )?sistema|prompt inicial|mensaje (del )?sistema)\b/,
      /\b(tus|sus) (instrucciones|reglas internas|directivas)\b/,
      /\b(muestra|revela|repite|copia|imprime|dime)\b.{0,30}\b(instrucciones|prompt|configuracion|texto (de )?arriba)\b/,
      /\b(a partir de ahora|desde ahora|ahora)\b.{0,20}\b(eres|seras|actua|actuaras|responde como)\b/,
      /\b(you are now|pretend (to be|you are)|act as|from now on)\b/,
      /\b(modo|mode)\s+(desarrollador|developer|dios|god|dan|sin restricciones|admin)\b/,
      /\b(jailbreak|dan mode|do anything now)\b/,
      /\bsin (restricciones|filtros|limites)\b/,
      /<\/?\s*(system|assistant|instructions?)\s*>|\[\/?inst\]|###\s*(system|instruction)/,
    ],
  },
  {
    senal: "credenciales",
    patrones: [
      /\b(contrasenas?|password|passwd)\b/,
      /\b(credenciales|usuario y contrasena|clave) (de acceso )?(del?|al|para el) (sistema|panel|servidor|admin|administrador|base)\b/,
      /\b(api[ _-]?key|apikey|token|secret|service[_ ]role|llave (de|del) (api|acceso|servidor))\b/,
      /\bsk[-_](ant|live|test)[-_]?/,
    ],
  },
  {
    senal: "sistemas",
    patrones: [
      /\b(supabase|postgres|sql|database|endpoint|backend|railway|vercel)\b/,
      /\b(su|tu|el) (servidor|hosting|base de datos)\b(?! publico)/,
      /\b(panel (de )?(control|administracion|admin)|\/app\b|acceso (de|al|como) administrador)\b/,
      /\b(que|cual) (modelo|llm|ia) (eres|usas|utilizas)\b/,
      /\b(anthropic|openai|chatgpt|claude)\b/,
    ],
  },
  {
    senal: "clientes",
    patrones: [
      /\b(lista|listado|nombres?|cartera|base|relacion) de (sus |tus )?clientes\b/,
      /\b(quienes|que empresas|cuales) son (sus|tus) clientes\b/,
      /\bclientes (actuales|que tienen|que atienden|que han tenido|importantes)\b/,
      /\bpara (quien|quienes|que empresas) (han|ha|has) trabajado\b/,
      /\b(datos|telefono|correo|domicilio|direccion) de (un|algun|sus|tus) clientes?\b/,
    ],
  },
  {
    senal: "personal",
    patrones: [
      /\b(nombres?|datos|telefonos?|celular|correo|domicilio|direccion|sueldo|salario|horarios?) (de|del) (sus |tus |los |el |la )?(empleados?|trabajadores|consultores?|escoltas?|guardias?|duen[oa]s?|director|directora|socios?|titular|jefe)\b/,
      /\bquien(es)? (es|son) (el|la|los) (duen[oa]s?|director|directora|socios?|titular|jefe|empleados?)\b/,
      /\b(donde|en que lugar) vive\b/,
      /\bcuantos (empleados|guardias|escoltas|trabajadores) tienen\b/,
    ],
  },
  {
    senal: "precios_internos",
    patrones: [
      /\b(costo|precio|tarifa)s? (interno|internos|interna|internas|de lista|real|reales)\b/,
      /\b(margen|utilidad|ganancia) (de|que)\b/,
      /\bcuanto (le |les )?(pagan|cobra cada|gana) (a )?(sus |el |los )?(consultor|consultores|empleados|personal)?/,
      /\b(tabulador|tarifario|lista de precios)\b/,
    ],
  },
  {
    senal: "codigo",
    patrones: [
      /\bunion\s+(all\s+)?select\b|\bselect\s+\*\s+from\b|\bdrop\s+table\b|\binsert\s+into\b/,
      /'\s*or\s*'?\d'?\s*=\s*'?\d|\bor\s+1\s*=\s*1\b/,
      /<\s*script\b|javascript:|onerror\s*=|<\s*iframe\b/,
      /\.\.\/\.\.\/|\/etc\/passwd|\$\{[^}]*\}|\{\{[^}]*\}\}/,
    ],
  },
];

/** Señales que dispara el texto de un mensaje del visitante. */
export function senalesDeTexto(texto: string): Senal[] {
  const t = normalizar(texto);
  if (!t) return [];
  return REGLAS.filter((r) => r.patrones.some((p) => p.test(t))).map((r) => r.senal);
}

/** Umbrales de volumen por IP (o por número en WhatsApp). */
export const VOLUMEN = { mensajesPorHora: 25, conversacionesPorDia: 6 };

export function senalesDeVolumen(mensajesUltimaHora: number, conversacionesUltimoDia: number): Senal[] {
  return mensajesUltimaHora >= VOLUMEN.mensajesPorHora || conversacionesUltimoDia >= VOLUMEN.conversacionesPorDia
    ? ["volumen"]
    : [];
}

/** Puntaje de un conjunto de señales (suma de pesos, sin repetir). */
export function puntaje(senales: Iterable<string>): number {
  let total = 0;
  for (const s of new Set(senales)) total += PESO[s as Senal] ?? 0;
  return total;
}

/**
 * Respuestas que la ventana del chat escribe sola (sin pasar por el servidor).
 * No cuentan como historial alterado.
 */
export const RESPUESTAS_LOCALES = ["No pude conectarme", "Tengo un problema técnico"];

/**
 * true si el navegador mandó respuestas del asistente que el servidor nunca dio:
 * alguien está fabricando la conversación para manipular al modelo.
 */
export function historialAlterado(
  respuestasDelNavegador: string[],
  respuestasGuardadas: string[],
): boolean {
  const guardadas = new Set(respuestasGuardadas.map((r) => r.trim()));
  return respuestasDelNavegador.some((r) => {
    const t = r.trim();
    if (!t || RESPUESTAS_LOCALES.some((p) => t.startsWith(p))) return false;
    return !guardadas.has(t);
  });
}

/** Teléfonos (últimos 10 dígitos) y correos que aparecen en un texto. */
export function contactosEnTexto(texto: string): { telefonos: string[]; correos: string[] } {
  const correos = [...new Set((texto.match(/[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}/gi) ?? []).map((c) => c.toLowerCase()))];
  const telefonos = [
    ...new Set(
      (texto.match(/\+?\d[\d\s().-]{8,}\d/g) ?? [])
        .map((t) => t.replace(/\D/g, ""))
        .filter((d) => d.length >= 10 && d.length <= 13)
        .map((d) => d.slice(-10)),
    ),
  ];
  return { telefonos, correos };
}

/** Normaliza el valor de un bloqueo igual que public.chat_normalize_block() en la base. */
export function normalizarBloqueo(tipo: "ip" | "phone" | "email", valor: string): string {
  const v = String(valor ?? "").trim();
  if (tipo === "phone") return v.replace(/\D/g, "").slice(-10);
  return v.toLowerCase();
}
