// Pasos o partes del trabajo que no se revisan en un proyecto (inmueble,
// riesgos, tratamiento, seguimiento, PESTEL, percepción, prevención de
// pérdidas, protección civil). Se guardan por diagnóstico en
// assessments.integral_profile.omisiones (columna jsonb del script 15), sin
// SQL nuevo. Omitir nunca borra lo capturado y se puede reactivar.
import { motivoValido } from "@/lib/responsables";
import type { Expediente, FasePrevia, PerfilIntegral, RegistroOmision } from "./tipos";

export const CLAVES_OMISION = [
  "inmueble", "riesgos", "tratamiento", "seguimiento", "pestel", "percepcion", "prevencion_perdidas", "proteccion_civil",
] as const;
export type ClaveOmision = (typeof CLAVES_OMISION)[number];

export interface DefOmision {
  clave: ClaveOmision;
  /** Nombre en el panel. */
  label: string;
  /** Nombre que lee el cliente en el informe ("No se revisó: ..."). */
  informe: string;
  /** Ejemplo de motivo (solo como placeholder). */
  ejemplo: string;
  /** Fases de project_phases que pasan a "No aplica" con el mismo motivo. */
  fases: number[];
}

export const OMISIONES: Record<ClaveOmision, DefOmision> = {
  inmueble: {
    clave: "inmueble", label: "Inmueble y plano", informe: "Recorrido del inmueble y plano",
    ejemplo: "Servicio sin visita: revisión documental", fases: [],
  },
  riesgos: {
    clave: "riesgos", label: "Riesgos", informe: "Análisis y valoración de riesgos",
    ejemplo: "Verificación rápida: solo observaciones", fases: [5, 6],
  },
  tratamiento: {
    clave: "tratamiento", label: "Tratamiento", informe: "Plan de tratamiento de riesgos",
    ejemplo: "Contrato solo de diagnóstico", fases: [7],
  },
  seguimiento: {
    clave: "seguimiento", label: "Seguimiento", informe: "Seguimiento de las acciones",
    ejemplo: "El servicio termina con la entrega del informe", fases: [8],
  },
  pestel: {
    clave: "pestel", label: "PESTEL", informe: "Análisis del contexto (PESTEL)",
    ejemplo: "Fuera del alcance contratado", fases: [],
  },
  percepcion: {
    clave: "percepcion", label: "Percepción", informe: "Encuesta de percepción y cultura de seguridad",
    ejemplo: "Personal insuficiente para una encuesta anónima", fases: [],
  },
  prevencion_perdidas: {
    clave: "prevencion_perdidas", label: "Prevención de pérdidas", informe: "Prevención de pérdidas",
    ejemplo: "No aplica al giro", fases: [],
  },
  proteccion_civil: {
    clave: "proteccion_civil", label: "Protección Civil", informe: "Protección civil",
    ejemplo: "Fuera del alcance contratado", fases: [],
  },
};

/** Partes del paso Diagnóstico que se pueden omitir. */
export const PARTES_DIAGNOSTICO: ClaveOmision[] = ["pestel", "percepcion", "prevencion_perdidas", "proteccion_civil"];

export type Omisiones = Partial<Record<ClaveOmision, RegistroOmision>>;

const esRegistro = (x: unknown): x is RegistroOmision =>
  !!x && typeof x === "object" && typeof (x as RegistroOmision).motivo === "string";

/** Omisiones válidas guardadas en el perfil (ignora claves desconocidas o mal formadas). */
export function omisionesDe(perfil: Pick<PerfilIntegral, "omisiones"> | null | undefined): Omisiones {
  const crudo = perfil && typeof perfil === "object" ? perfil.omisiones : null;
  if (!crudo || typeof crudo !== "object") return {};
  const out: Omisiones = {};
  for (const c of CLAVES_OMISION) {
    const r = (crudo as Record<string, unknown>)[c];
    if (esRegistro(r)) {
      out[c] = { motivo: r.motivo, por: r.por ?? null, fecha: r.fecha ?? "" };
      if (r.fasesPrevias && typeof r.fasesPrevias === "object") out[c]!.fasesPrevias = r.fasesPrevias;
    }
  }
  return out;
}

export const estaOmitido = (perfil: Pick<PerfilIntegral, "omisiones"> | null | undefined, clave: ClaveOmision) =>
  !!omisionesDe(perfil)[clave];

/**
 * Perfil crudo del diagnóstico (lo que está guardado). Sin perfil se guardan
 * solo las omisiones: así el giro y los módulos se siguen tomando de los
 * instrumentos (perfilDe) y el listado no muestra un perfil que no existe.
 */
const base = (perfil: Partial<PerfilIntegral> | null | undefined): Partial<PerfilIntegral> =>
  perfil && typeof perfil === "object" ? perfil : {};

/** Perfil con la parte omitida. Lanza un error si el motivo es corto. No toca ningún otro dato. */
export function conOmision(
  perfil: Partial<PerfilIntegral> | null | undefined, clave: ClaveOmision, motivo: string, por: string | null, fecha = new Date().toISOString(),
  fasesPrevias?: Record<string, FasePrevia>,
): Partial<PerfilIntegral> {
  if (!motivoValido(motivo)) throw new Error("Escribe el motivo (al menos 5 letras).");
  const b = base(perfil);
  const registro: RegistroOmision = { motivo: motivo.trim(), por, fecha, ...(fasesPrevias && Object.keys(fasesPrevias).length ? { fasesPrevias } : {}) };
  return { ...b, omisiones: { ...(b.omisiones ?? {}), [clave]: registro } };
}

/** Perfil sin la omisión (Reactivar). */
export function sinOmision(perfil: Partial<PerfilIntegral> | null | undefined, clave: ClaveOmision): Partial<PerfilIntegral> {
  const b = base(perfil);
  const resto = { ...(b.omisiones ?? {}) };
  delete resto[clave];
  return { ...b, omisiones: resto };
}

/** Líneas para el informe: "No se revisó: X. Motivo: ...". En el orden del trabajo. */
export function lineasNoRevisado(perfil: Pick<PerfilIntegral, "omisiones"> | null | undefined): string[] {
  const o = omisionesDe(perfil);
  return CLAVES_OMISION.filter((c) => o[c]).map((c) => {
    const motivo = o[c]!.motivo.trim();
    return `No se revisó: ${OMISIONES[c].informe}. Motivo: ${motivo}${/[.!?]$/.test(motivo) ? "" : "."}`;
  });
}

/** Instrumento de cada parte del cuestionario que se puede omitir. */
const INSTRUMENTO_DE: Partial<Record<ClaveOmision, string>> = {
  percepcion: "DIS-PERC", prevencion_perdidas: "DIS-PP", proteccion_civil: "DIS-PC",
};

type ExpDatos = Pick<Expediente,
  "diagnostico" | "instrumentos" | "preguntas" | "respuestas" | "factores" | "escenarios" | "evaluaciones" | "tratamientos"
  | "recomendaciones" | "acciones" | "indicadores" | "seguimientos">;

/** ¿Ya hay datos capturados en esa parte? (para avisar antes de omitirla; nunca se borran). */
export function hayDatosEn(exp: ExpDatos, clave: ClaveOmision, inmueblesDelProyecto = 0): boolean {
  switch (clave) {
    case "inmueble": return inmueblesDelProyecto > 0 || !!exp.diagnostico.site_id;
    case "riesgos": return exp.escenarios.length > 0 || exp.evaluaciones.length > 0;
    case "tratamiento": return exp.tratamientos.length > 0 || exp.recomendaciones.length > 0 || exp.acciones.length > 0;
    case "seguimiento": return exp.indicadores.length > 0 || exp.seguimientos.length > 0;
    case "pestel": return exp.factores.length > 0;
    default: {
      const code = INSTRUMENTO_DE[clave];
      const versiones = new Set(exp.instrumentos.filter((i) => i.code === code).map((i) => i.versionId));
      const preguntas = new Set(exp.preguntas.filter((q) => versiones.has(q.instrument_version_id)).map((q) => q.id));
      const conRespuestas = exp.respuestas.some((r) => preguntas.has(r.question_id));
      return conRespuestas || (clave === "percepcion" && !!exp.diagnostico.integral_profile?.percepcion);
    }
  }
}
