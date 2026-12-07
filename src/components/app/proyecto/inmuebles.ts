// Inmuebles ligados a un proyecto (paso 2): los de este navegador y los
// guardados en la base, y la liga al módulo Inmuebles y sedes ya filtrado.
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cargar as cargarLocales, type Inmueble } from "@/lib/plano/inmuebles";
import { cargarDeNube, unirConNube } from "@/lib/plano/nube";

/** Inmuebles del proyecto: los del navegador y, si se puede, los de la base. */
export function useInmueblesDelProyecto(sb: SupabaseClient, proyectoId: string, conNube: boolean) {
  const [lista, setLista] = useState<Inmueble[]>(() => inmueblesLocales(proyectoId));
  useEffect(() => {
    setLista(inmueblesLocales(proyectoId));
    if (!conNube) return;
    let vivo = true;
    cargarDeNube(sb)
      .then((remotos) => {
        if (!vivo) return;
        setLista(unirConNube(cargarLocales().inmuebles, remotos).filter((i) => i.proyectoId === proyectoId));
      })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [sb, proyectoId, conNube]);
  return lista;
}

export function inmueblesLocales(proyectoId: string): Inmueble[] {
  try {
    return cargarLocales().inmuebles.filter((i) => i.proyectoId === proyectoId);
  } catch {
    return [];
  }
}

/** Inmuebles y sedes filtrado por el proyecto (solo en esta visita) y, con volver, la liga de regreso al paso. */
export function rutaInmuebles(proyectoId: string, inmuebleId?: string, volver?: string): string {
  const q = new URLSearchParams({ proyecto: proyectoId });
  if (inmuebleId) q.set("inmueble", inmuebleId);
  if (volver) q.set("volver", volver);
  return `/app/inmuebles?${q.toString()}`;
}
