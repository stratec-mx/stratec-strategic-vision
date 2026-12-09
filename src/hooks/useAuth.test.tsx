import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

type Res = { data: unknown; error: { code?: string; message: string } | null };
let tables: Record<string, Res> = {};
let avisarSesion: ((evento: string, sesion: unknown) => void) | null = null;
let consultas = 0;
let leerSesion: () => Promise<unknown> = () => Promise.resolve({ data: { session: { user: { id: "u1" } } } });
const chain = (table: string) => {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "in"]) q[m] = () => q;
  q.then = (ok: (v: Res) => unknown, ko: (e: unknown) => unknown) =>
    Promise.resolve(tables[table] ?? { data: [], error: null }).then(ok, ko);
  return q;
};
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => { consultas++; return chain(t); },
    auth: {
      onAuthStateChange: (cb: (evento: string, sesion: unknown) => void) => {
        avisarSesion = cb;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      getSession: () => leerSesion(),
      signOut: vi.fn(),
    },
  },
}));

import { AuthProvider, useAuth } from "./useAuth";

const Probe = () => {
  const { loading, hasCapability, capabilitiesMissing } = useAuth();
  if (loading) return <div>cargando</div>;
  return (
    <div>
      <span data-testid="prepare">{String(hasCapability("mdesr.prepare"))}</span>
      <span data-testid="approve">{String(hasCapability("mdesr.approve"))}</span>
      <span data-testid="missing">{String(capabilitiesMissing)}</span>
    </div>
  );
};
const montar = () => render(<AuthProvider><Probe /></AuthProvider>);

describe("useAuth.hasCapability", () => {
  beforeEach(() => {
    tables = { access_rules: { data: [], error: null } };
    leerSesion = () => Promise.resolve({ data: { session: { user: { id: "u1" } } } });
  });

  it("analista: facultades del rol, y aprobar no aunque tenga una fila vieja", async () => {
    tables.user_roles = { data: [{ role: "analyst" }], error: null };
    tables.user_capabilities = { data: [{ capability: "mdesr.approve" }], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId("prepare")).toHaveTextContent("true"));
    expect(screen.getByTestId("approve")).toHaveTextContent("false");
    expect(screen.getByTestId("missing")).toHaveTextContent("false");
  });

  it("consultor aprueba y elabora", async () => {
    tables.user_roles = { data: [{ role: "consultant" }], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId("approve")).toHaveTextContent("true"));
    expect(screen.getByTestId("prepare")).toHaveTextContent("true");
  });

  it("admin: trae las facultades técnicas por su rol", async () => {
    tables.user_roles = { data: [{ role: "admin" }], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId("approve")).toHaveTextContent("true"));
    expect(screen.getByTestId("prepare")).toHaveTextContent("true");
  });

  it("un deny le retira al admin una facultad de su rol", async () => {
    tables.user_roles = { data: [{ role: "admin" }], error: null };
    tables.user_capabilities = { data: [{ capability: "mdesr.approve", effect: "deny" }], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId("prepare")).toHaveTextContent("true"));
    expect(screen.getByTestId("approve")).toHaveTextContent("false");
  });

  it("sin la tabla (falta 09) no se rompe: quedan las del rol", async () => {
    tables.user_roles = { data: [{ role: "analyst" }], error: null };
    tables.user_capabilities = { data: null, error: { code: "PGRST205", message: "not found" } };
    montar();
    await waitFor(() => expect(screen.getByTestId("missing")).toHaveTextContent("true"));
    expect(screen.getByTestId("prepare")).toHaveTextContent("true");
    expect(screen.getByTestId("approve")).toHaveTextContent("false");
  });

  it("al renovarse la sesión del mismo usuario no vuelve a mostrar la verificación (no se desmonta el panel)", async () => {
    tables.user_roles = { data: [{ role: "analyst" }], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId("prepare")).toBeInTheDocument());
    act(() => avisarSesion?.("TOKEN_REFRESHED", { user: { id: "u1" } }));
    expect(screen.queryByText("cargando")).toBeNull();
    expect(screen.getByTestId("prepare")).toBeInTheDocument();
  });

  it("si entra otra persona sí vuelve a verificar", async () => {
    tables.user_roles = { data: [{ role: "analyst" }], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId("prepare")).toBeInTheDocument());
    act(() => avisarSesion?.("SIGNED_IN", { user: { id: "u2" } }));
    expect(screen.getByText("cargando")).toBeInTheDocument();
  });

  it("no consulta Supabase dentro del aviso de sesión (evita que el panel se trabe al renovar el token)", async () => {
    tables.user_roles = { data: [{ role: "analyst" }], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId("prepare")).toBeInTheDocument());
    const antes = consultas;
    act(() => avisarSesion?.("SIGNED_IN", { user: { id: "u3" } }));
    expect(consultas).toBe(antes);
    await waitFor(() => expect(consultas).toBeGreaterThan(antes));
  });
});

describe("useAuth: verificación que no responde", () => {
  it("si la sesión no responde, deja de cargar y marca el acceso como no verificado", async () => {
    vi.useFakeTimers();
    leerSesion = () => new Promise(() => {});
    const Ver = () => {
      const { loading, accessFailed } = useAuth();
      return <div>{loading ? "cargando" : `fallo:${String(accessFailed)}`}</div>;
    };
    render(<AuthProvider><Ver /></AuthProvider>);
    expect(screen.getByText("cargando")).toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(12000); });
    expect(screen.getByText("fallo:true")).toBeInTheDocument();
    vi.useRealTimers();
  });

  it("si la sesión llega por aviso pero los permisos no responden, tampoco se queda verificando", async () => {
    vi.useFakeTimers();
    leerSesion = () => new Promise(() => {});
    tables.user_roles = undefined as unknown as Res;
    const original = tables;
    tables = new Proxy(original, { get: (o, k) => (k === "user_roles" ? new Promise(() => {}) : (o as Record<string, Res>)[k as string]) }) as typeof tables;
    const Ver = () => {
      const { loading, accessFailed } = useAuth();
      return <div>{loading ? "cargando" : `fallo:${String(accessFailed)}`}</div>;
    };
    render(<AuthProvider><Ver /></AuthProvider>);
    await act(async () => { vi.advanceTimersByTime(8000); });
    act(() => avisarSesion?.("SIGNED_IN", { user: { id: "u9" } }));
    await act(async () => { vi.advanceTimersByTime(11000); });
    expect(screen.getByText("cargando")).toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect(screen.getByText("fallo:true")).toBeInTheDocument();
    vi.useRealTimers();
    tables = original;
  });
});

