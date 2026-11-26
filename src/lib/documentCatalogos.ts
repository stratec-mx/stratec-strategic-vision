// Listas de opciones del editor de Documentos. Cada campo deja "Otro" para escribir lo que no esté aquí.

import type { Inmueble } from "@/lib/plano/inmuebles";

export interface GrupoOpciones {
  titulo: string;
  opciones: string[];
}

/** Riesgos frecuentes en los estudios de STRATEC, agrupados por origen. */
export const RIESGOS_CATALOGO: GrupoOpciones[] = [
  {
    titulo: "Delictivos",
    opciones: [
      "Robo con violencia",
      "Robo sin violencia",
      "Robo hormiga o interno",
      "Robo de vehículo o autopartes",
      "Asalto a personal o visitantes",
      "Intrusión fuera de horario",
      "Extorsión telefónica",
      "Extorsión presencial (cobro de piso)",
      "Secuestro o privación de la libertad",
      "Vandalismo",
      "Amenaza de bomba",
    ],
  },
  {
    titulo: "Sociales y organizacionales",
    opciones: [
      "Manifestaciones o disturbios",
      "Violencia laboral",
      "Fuga de información",
      "Ataque informático",
      "Fraude",
    ],
  },
  {
    titulo: "Naturales",
    opciones: ["Sismo", "Inundación", "Lluvias intensas", "Deslave", "Incendio forestal", "Caída de ceniza volcánica"],
  },
  {
    titulo: "Técnicos y sanitarios",
    opciones: [
      "Incendio",
      "Fuga de gas",
      "Explosión",
      "Falla eléctrica prolongada",
      "Accidente laboral",
      "Emergencia médica",
      "Contingencia sanitaria",
    ],
  },
];

/** Estrategias de tratamiento de ISO 31000. */
export const ESTRATEGIAS_TRATAMIENTO = ["Evitar", "Reducir", "Transferir", "Aceptar"] as const;
export type EstrategiaTratamiento = (typeof ESTRATEGIAS_TRATAMIENTO)[number];

/** "Reducir: botón de pánico" → { estrategia: "Reducir", detalle: "botón de pánico" }. */
export function separarTratamiento(texto: string): { estrategia?: EstrategiaTratamiento; detalle: string } {
  const m = /^\s*(evitar|reducir|transferir|aceptar)\b\s*[:.-]?\s*(.*)$/is.exec(texto ?? "");
  if (!m) return { detalle: texto ?? "" };
  const estrategia = ESTRATEGIAS_TRATAMIENTO.find((e) => e.toLowerCase() === m[1].toLowerCase());
  return { estrategia, detalle: m[2] };
}

export const unirTratamiento = (estrategia: EstrategiaTratamiento | undefined, detalle: string) =>
  estrategia ? (detalle.trim() ? `${estrategia}: ${detalle}` : estrategia) : detalle;

/** Áreas comunes de un inmueble. */
export const AREAS_COMUNES = [
  "Acceso principal",
  "Acceso vehicular",
  "Recepción",
  "Estacionamiento",
  "Perímetro",
  "Azotea",
  "Caja o área de cobro",
  "Oficinas",
  "Archivo",
  "Cuarto de servidores (site)",
  "Almacén o bodega",
  "Cuarto eléctrico",
  "Área de carga y descarga",
  "Comedor o cocina",
  "Sanitarios",
  "Escaleras",
  "Pasillos",
  "Entorno exterior",
];

/** Áreas del inmueble: primero los espacios con nombre del croquis, luego las comunes (sin repetir). */
export function areasParaHallazgos(inm?: Inmueble): string[] {
  const propias = inm
    ? inm.croquis.niveles.flatMap((n) => n.espacios.filter((e) => e.nombre.trim() && !e.pendiente).map((e) => (inm.croquis.niveles.length > 1 ? `${n.nombre} · ${e.nombre.trim()}` : e.nombre.trim())))
    : [];
  const vistas = new Set<string>();
  return [...propias, ...AREAS_COMUNES].filter((a) => {
    const k = a.toLowerCase();
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}

/** Puestos que suelen quedar como responsables de una acción. */
export const RESPONSABLES = [
  "Dirección general",
  "Administración",
  "Recursos humanos",
  "Seguridad y vigilancia",
  "Mantenimiento",
  "Sistemas",
  "Tesorería o finanzas",
  "Jurídico",
  "Unidad Interna de Protección Civil",
  "Brigadas de emergencia",
  "Proveedor externo",
  "STRATEC",
];

/** Los 36 municipios de Morelos. */
export const MUNICIPIOS_MORELOS = [
  "Amacuzac", "Atlatlahucan", "Axochiapan", "Ayala", "Coatetelco", "Coatlán del Río", "Cuautla", "Cuernavaca",
  "Emiliano Zapata", "Hueyapan", "Huitzilac", "Jantetelco", "Jiutepec", "Jojutla", "Jonacatepec de Leandro Valle",
  "Mazatepec", "Miacatlán", "Ocuituco", "Puente de Ixtla", "Temixco", "Temoac", "Tepalcingo", "Tepoztlán", "Tetecala",
  "Tetela del Volcán", "Tlalnepantla", "Tlaltizapán de Zapata", "Tlaquiltenango", "Tlayacapan", "Totolapan",
  "Xochitepec", "Xoxocotla", "Yautepec", "Yecapixtla", "Zacatepec", "Zacualpan de Amilpas",
];
