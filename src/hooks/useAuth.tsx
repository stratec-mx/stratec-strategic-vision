import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { RESOURCES, type Action, type Permissions, type Resource } from "@/lib/access";
import { effectiveCapabilities, isMissingTable, type Capability, type CapabilityRow } from "@/lib/capabilities";

export type Role = "admin" | "consultant" | "analyst" | "operations" | "advisor" | "viewer" | "executive";

interface AuthCtx {
  session: Session | null;
  user: User | null;
  roles: Role[];
  loading: boolean;
  hasAccess: boolean;
  isAdmin: boolean;
  /** Permisos efectivos por módulo (unión de los roles del usuario; admin = todo). */
  permissions: Permissions;
  can: (resource: Resource, action?: Action) => boolean;
  /** Facultades M-DESR efectivas: las del rol más las dadas, menos las retiradas (el admin trae todas). */
  capabilities: Set<Capability>;
  hasCapability: (cap: Capability) => boolean;
  /** true si la tabla user_capabilities aún no existe (falta correr el script 09). */
  capabilitiesMissing: boolean;
  /** true si no se pudo verificar el acceso (red lenta, sesión trabada); se ofrece reintentar. */
  accessFailed: boolean;
  /** Vuelve a leer roles y permisos (p. ej. después de cambiar la matriz de accesos). */
  refreshAccess: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({} as AuthCtx);

const ALL: Permissions = Object.fromEntries(RESOURCES.map((r) => [r.id, { read: true, write: true }])) as Permissions;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permissions>({});
  const [capabilities, setCapabilities] = useState<Set<Capability>>(new Set());
  const [capabilitiesMissing, setCapabilitiesMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rolesLoaded, setRolesLoaded] = useState(false);
  const [accessFailed, setAccessFailed] = useState(false);
  const usuarioActual = useRef<string | null>(null);

  const loadAccess = useCallback(async (uid: string) => {
    try {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", uid);
      // Sin rol o con error: sin acceso. La BD decide los permisos; nunca se asume admin.
      const r = error ? [] : (data ?? []).map((x) => x.role as Role);
      if (error) console.warn("[useAuth] No se pudieron cargar los roles:", error.message);
      setAccessFailed(!!error);
      setRoles(r);

      if (r.includes("admin")) {
        setPermissions(ALL);
      } else if (r.length) {
        const { data: rules, error: rulesErr } = await supabase
          .from("access_rules")
          .select("resource, can_read, can_write")
          .in("role", r);
        if (rulesErr) console.warn("[useAuth] No se pudieron cargar los permisos:", rulesErr.message);
        const perms: Permissions = {};
        for (const rule of rules ?? []) {
          const key = rule.resource as Resource;
          const cur = perms[key] ?? { read: false, write: false };
          perms[key] = { read: cur.read || rule.can_read || rule.can_write, write: cur.write || rule.can_write };
        }
        setPermissions(perms);
      } else {
        setPermissions({});
      }

      // Facultades M-DESR: las del rol + las dadas − las retiradas (deny).
      // Si la tabla no existe todavía (script 09 sin correr), solo las del rol.
      let rows: CapabilityRow[] = [];
      if (r.length) {
        const { data: own, error: capErr } = await supabase.from("user_capabilities").select("capability, effect").eq("user_id", uid);
        setCapabilitiesMissing(isMissingTable(capErr));
        if (capErr && !isMissingTable(capErr)) console.warn("[useAuth] No se pudieron cargar las facultades:", capErr.message);
        rows = own ?? [];
      }
      setCapabilities(effectiveCapabilities(r, rows));
    } catch (err) {
      console.warn("[useAuth] Error inesperado cargando accesos:", err instanceof Error ? err.message : err);
      setAccessFailed(true);
      setRoles([]);
      setPermissions({});
      setCapabilities(new Set());
    }
    setRolesLoaded(true);
  }, []);

  useEffect(() => {
    // Red de seguridad: si la red o la sesión no responden, no dejar la pantalla en
    // "Verificando acceso…". Se vuelve a armar cada vez que se empieza a verificar.
    let limite: ReturnType<typeof setTimeout> | undefined;
    const quitarLimite = () => { if (limite) clearTimeout(limite); limite = undefined; };
    const armarLimite = () => {
      quitarLimite();
      limite = setTimeout(() => { setAccessFailed(true); setLoading(false); setRolesLoaded(true); }, 12000);
    };
    armarLimite();

    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        // Al volver a la pestaña, Supabase renueva la sesión (TOKEN_REFRESHED o SIGNED_IN del mismo
        // usuario). Si es la misma persona, los permisos se recargan sin mostrar "Verificando acceso…":
        // así no se desmonta el panel ni se pierde lo que estaba en pantalla.
        const mismoUsuario = usuarioActual.current === s.user.id;
        usuarioActual.current = s.user.id;
        if (!mismoUsuario) { setRolesLoaded(false); armarLimite(); }
        // Fuera del callback: consultar Supabase dentro de onAuthStateChange bloquea el candado de la
        // sesión (pasa al renovar un token vencido, típico en el teléfono) y el panel se quedaba en
        // "Verificando acceso…" para siempre.
        const uid = s.user.id;
        setTimeout(() => { void loadAccess(uid).finally(() => { if (!mismoUsuario) quitarLimite(); }); }, 0);
      } else {
        usuarioActual.current = null;
        setRoles([]);
        setPermissions({});
        setCapabilities(new Set());
        setRolesLoaded(true);
      }
    });

    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        usuarioActual.current = s.user.id;
        loadAccess(s.user.id).finally(() => { quitarLimite(); setLoading(false); });
      } else {
        quitarLimite();
        setRolesLoaded(true);
        setLoading(false);
      }
    }).catch((err) => {
      console.warn("[useAuth] No se pudo leer la sesión:", err instanceof Error ? err.message : err);
      quitarLimite();
      setRolesLoaded(true);
      setLoading(false);
    });

    return () => { quitarLimite(); sub.subscription.unsubscribe(); };
  }, [loadAccess]);

  const signOut = async () => { await supabase.auth.signOut(); };
  const refreshAccess = useCallback(async () => { if (user) await loadAccess(user.id); }, [user, loadAccess]);
  const can = useCallback((resource: Resource, action: Action = "read") => !!permissions[resource]?.[action], [permissions]);
  const hasCapability = useCallback((cap: Capability) => capabilities.has(cap), [capabilities]);

  return (
    <Ctx.Provider
      value={{
        session,
        user,
        roles,
        loading: loading || (!!session && !rolesLoaded),
        hasAccess: roles.length > 0,
        isAdmin: roles.includes("admin"),
        permissions,
        can,
        capabilities,
        hasCapability,
        capabilitiesMissing,
        accessFailed,
        refreshAccess,
        signOut,
      }}
    >
      {children}
    </Ctx.Provider>
  );
};

export const useAuth = () => useContext(Ctx);
