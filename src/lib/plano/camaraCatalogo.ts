// Datos técnicos de referencia para cámaras: formatos de sensor, resoluciones y perfiles genéricos.
// Los perfiles son de mercado (sin marca) y sirven de punto de partida; los datos del fabricante mandan.
// Sin dependencias: lo usan simbolos.ts (opciones de la ficha) y camaraOptica.ts (cálculo).

/** Ancho útil del sensor en mm (imagen 16:9 o 4:3 según el formato habitual en CCTV). */
export const SENSORES: Record<string, number> = {
  '1/3"': 4.8,
  '1/2.9"': 5.1,
  '1/2.8"': 5.6,
  '1/2.7"': 5.8,
  '1/2.5"': 6.0,
  '1/1.8"': 7.2,
  '1/1.2"': 10.7,
};
export const SENSOR_POR_OMISION = '1/2.8"';

/** Resoluciones de la ficha y sus píxeles horizontales. */
export const RESOLUCIONES: { etiqueta: string; px: number }[] = [
  { etiqueta: "1 MP", px: 1280 },
  { etiqueta: "2 MP (1080p)", px: 1920 },
  { etiqueta: "3 MP", px: 2304 },
  { etiqueta: "4 MP", px: 2560 },
  { etiqueta: "5 MP", px: 2880 },
  { etiqueta: "6 MP", px: 3072 },
  { etiqueta: "8 MP (4K)", px: 3840 },
  { etiqueta: "12 MP", px: 4000 },
];

export interface PerfilCamara {
  nombre: string;
  ficha: Record<string, string | number | boolean>;
}

const P = (nombre: string, tipo: string, mp: string, mm: number | undefined, ir: number, extra: Record<string, string | number | boolean> = {}): PerfilCamara => ({
  nombre,
  ficha: {
    tipo_camara: tipo,
    megapixeles: mp,
    lente: extra.lente ?? "Fija",
    ...(mm ? { lente_mm: mm } : {}),
    sensor: SENSOR_POR_OMISION,
    vision_nocturna: true,
    alcance_ir_m: ir,
    ...extra,
  },
});

/** Perfiles genéricos frecuentes en el mercado. Se reemplazan o amplían con el catálogo de STRATEC. */
export const PERFILES_CAMARA: PerfilCamara[] = [
  P("Bullet 2 MP · 2.8 mm", "Bullet", "2 MP (1080p)", 2.8, 30),
  P("Bullet 2 MP · 3.6 mm", "Bullet", "2 MP (1080p)", 3.6, 30),
  P("Bullet 4 MP · 2.8 mm", "Bullet", "4 MP", 2.8, 30),
  P("Bullet 4 MP · 4 mm", "Bullet", "4 MP", 4, 40),
  P("Bullet 4 MP · 6 mm", "Bullet", "4 MP", 6, 50),
  P("Bullet 8 MP · 4 mm", "Bullet", "8 MP (4K)", 4, 40),
  P("Bullet varifocal 4 MP · 2.8–12 mm", "Bullet", "4 MP", 2.8, 60, { lente: "Varifocal" }),
  P("Domo 2 MP · 2.8 mm", "Domo", "2 MP (1080p)", 2.8, 20),
  P("Domo 4 MP · 2.8 mm", "Domo", "4 MP", 2.8, 30),
  P("Domo varifocal 4 MP · 2.8–12 mm", "Domo", "4 MP", 2.8, 40, { lente: "Varifocal" }),
  P("Turret 4 MP · 2.8 mm", "Turret", "4 MP", 2.8, 30),
  P("Turret 8 MP · 2.8 mm", "Turret", "8 MP (4K)", 2.8, 30),
  P("PTZ 4 MP · 25x (4.8–120 mm)", "PTZ (motorizada)", "4 MP", 4.8, 150, { lente: "Varifocal" }),
  P("Ojo de pez 12 MP", "Ojo de pez (360°)", "12 MP", undefined, 15),
  P("LPR 2 MP · 8–32 mm", "Bullet", "2 MP (1080p)", 12, 50, { lente: "Varifocal", lpr: true }),
];

export const perfilCamara = (nombre: unknown) => PERFILES_CAMARA.find((p) => p.nombre === nombre);
