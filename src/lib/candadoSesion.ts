// Candado de la sesión de Supabase dentro de la pestaña.
// El candado por omisión usa navigator.locks, que en algunos teléfonos se queda tomado
// (pestañas suspendidas o restauradas) y deja el panel en "Verificando acceso…" para siempre.
// Este candado ordena las operaciones de la sesión en la misma pestaña y, si una espera
// más de lo permitido, sigue adelante en lugar de trabarse.
const colas = new Map<string, Promise<unknown>>();

export async function candadoSesion<R>(nombre: string, espera: number, fn: () => Promise<R>): Promise<R> {
  const previa = colas.get(nombre) ?? Promise.resolve();
  const limite = espera > 0 ? espera : 10000;
  const turno = Promise.race([
    previa.catch(() => undefined),
    new Promise<void>((ok) => setTimeout(ok, limite)),
  ]);
  const actual = turno.then(() => fn());
  const cola = actual.catch(() => undefined);
  colas.set(nombre, cola);
  try {
    return await actual;
  } finally {
    if (colas.get(nombre) === cola) colas.delete(nombre);
  }
}

/** fetch con tiempo límite: con mala señal, una petición colgada no debe trabar la sesión. */
export function fetchConLimite(ms = 20000): typeof fetch {
  return (entrada, init) => {
    if (init?.signal || typeof AbortController === "undefined") return fetch(entrada, init);
    const control = new AbortController();
    const t = setTimeout(() => control.abort(), ms);
    return fetch(entrada, { ...init, signal: control.signal }).finally(() => clearTimeout(t));
  };
}
