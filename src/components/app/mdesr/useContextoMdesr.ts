// Lo que comparten los tres módulos de M-DESR: proyectos visibles, funciones
// del usuario, diagnósticos, biblioteca del 15, columnas del 15 y nombres.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useAuth } from "@/hooks/useAuth";
import {
  MdesrError, cargarBiblioteca, clienteMdesr, detectarExtras, errorMdesr, faltaObjeto, listarDiagnosticos, listarProyectos,
  misFunciones, nombresEquipo,
  type Biblioteca, type DiagnosticoResumen, type Extras15, type ProyectoVisible, type Sesion,
} from "@/lib/mdesr";

export interface ContextoMdesr {
  sb: SupabaseClient;
  sesion: Sesion;
  proyectos: ProyectoVisible[];
  funciones: Record<string, string[]>;
  diagnosticos: DiagnosticoResumen[];
  biblioteca: Biblioteca | null;
  extras: Extras15;
  nombres: Record<string, string>;
  falta10: boolean;
  falta15: boolean;
  cargando: boolean;
  /** Error de lectura que no es "falta el script" (sin red, permisos). */
  error: string | null;
  recargar: () => Promise<void>;
}

const esFaltaObjeto = (e: unknown) => faltaObjeto(e as { code?: string });

export function useContextoMdesr(): ContextoMdesr {
  const { roles, user, hasCapability } = useAuth();
  const sb = useMemo(() => clienteMdesr(), []);
  const userId = user?.id;
  const sesion: Sesion = useMemo(() => ({ userId, roles, hasCapability }), [userId, roles, hasCapability]);
  const [proyectos, setProyectos] = useState<ProyectoVisible[]>([]);
  const [funciones, setFunciones] = useState<Record<string, string[]>>({});
  const [diagnosticos, setDiagnosticos] = useState<DiagnosticoResumen[]>([]);
  const [biblioteca, setBiblioteca] = useState<Biblioteca | null>(null);
  const [extras, setExtras] = useState<Extras15>({ columnas: false });
  const [nombres, setNombres] = useState<Record<string, string>>({});
  const [falta10, setFalta10] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [p, f, d, b, x, n] = await Promise.all([
        listarProyectos(sb),
        userId ? misFunciones(sb, userId) : Promise.resolve({}),
        listarDiagnosticos(sb),
        cargarBiblioteca(sb),
        detectarExtras(sb),
        nombresEquipo(sb),
      ]);
      setFalta10(false);
      setProyectos(p);
      setFunciones(f);
      setDiagnosticos(d);
      setBiblioteca(b);
      setExtras(x);
      setNombres(n);
    } catch (e) {
      if (esFaltaObjeto(e)) {
        setFalta10(true);
        setProyectos([]);
        setDiagnosticos([]);
        setBiblioteca(null);
      } else {
        setError(e instanceof MdesrError ? e.message : errorMdesr(e as { message?: string }, "No se pudo cargar la información"));
      }
    } finally {
      setCargando(false);
    }
  }, [sb, userId]);

  useEffect(() => { void recargar(); }, [recargar]);

  const falta15 = !falta10 && !cargando && !error && (!biblioteca?.metodologia || !biblioteca?.escala);

  return { sb, sesion, proyectos, funciones, diagnosticos, biblioteca, extras, nombres, falta10, falta15, cargando, error, recargar };
}
