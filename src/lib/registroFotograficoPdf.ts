// Apartado "Registro fotográfico" del PDF: por hallazgo, código, título, nivel
// de riesgo y las fotos de antes y después lado a lado, con fecha y leyenda.
// Las imágenes se cargan al generar (cargarFoto) y aquí solo se dibujan.
import { GOLD, INK, NAVY, RULE, STEEL, ZEBRA } from "@/lib/quotePdf";
import { LEVEL_RGB, SEVERITY_LABEL, SEVERITY_TO_LEVEL, photoLogConFotos, type PhotoItem, type PhotoLogEntry } from "@/lib/documentTemplates";

type RGB = [number, number, number];

/** Imagen lista para jsPDF. */
export interface FotoCargada {
  dataUrl: string;
  formato: "JPEG" | "PNG";
  ancho: number;
  alto: number;
}
/** La evidencia ya no se puede publicar (retirada o con datos personales): no se imprime ni su leyenda. */
export const FOTO_EXCLUIDA = "excluida" as const;
/** Foto lista, null si no se pudo bajar o FOTO_EXCLUIDA si ya no es publicable. */
export type ResultadoFoto = FotoCargada | null | typeof FOTO_EXCLUIDA;
/** Carga la imagen de una evidencia por su id. */
export type CargarFoto = (evidenceId: string) => Promise<ResultadoFoto>;

export const TEXTO_PENDIENTE = "Pendiente de cierre";
export const TEXTO_NO_DISPONIBLE = "Foto no disponible";
export const TEXTO_SIN_FOTO_PREVIA = "Sin foto previa";
export const NOTA_REGISTRO =
  "Fotos de las condiciones observadas (antes) y del cierre de las acciones que las atienden (después). No se incluyen fotos con datos personales.";

export interface ParFotos {
  antes: PhotoItem | null;
  despues: PhotoItem | null;
}
export interface FilaRegistro {
  entrada: PhotoLogEntry;
  pares: ParFotos[];
  /**
   * El hallazgo no tiene ninguna foto de después (ni elegida ni quitada): el
   * primer par lleva "Pendiente de cierre". Si las hay pero se quitaron todas,
   * la celda queda vacía.
   */
  pendiente: boolean;
}

/** Arma los renglones: solo fotos elegidas, emparejadas antes con después en orden. */
export function filasRegistro(log: PhotoLogEntry[] | undefined): FilaRegistro[] {
  return photoLogConFotos(log).map((entrada) => {
    const antes = entrada.before.filter((p) => p.include);
    const despues = entrada.after.filter((p) => p.include);
    const n = Math.max(antes.length, despues.length, 1);
    const pares = Array.from({ length: n }, (_, i) => ({ antes: antes[i] ?? null, despues: despues[i] ?? null }));
    return { entrada, pares, pendiente: entrada.after.length === 0 };
  });
}

/**
 * Quita del registro las fotos que el cargador marcó como FOTO_EXCLUIDA (se
 * retiraron o se marcaron con datos personales después de traerlas). Se aplica
 * antes de decidir si el apartado se imprime y antes de armar los renglones.
 */
export function quitarExcluidas(log: PhotoLogEntry[] | undefined, fotos: Map<string, ResultadoFoto>): PhotoLogEntry[] | undefined {
  if (!log) return log;
  const vale = (p: PhotoItem) => fotos.get(p.evidenceId) !== FOTO_EXCLUIDA;
  return log.map((e) => ({ ...e, before: e.before.filter(vale), after: e.after.filter(vale) }));
}

/** Solo las fotos cargadas o fallidas (sin las excluidas), para dibujar. */
export const fotosParaDibujo = (fotos: Map<string, ResultadoFoto>): Map<string, FotoCargada | null> =>
  new Map([...fotos].filter((kv): kv is [string, FotoCargada | null] => kv[1] !== FOTO_EXCLUIDA));

/** Ids de las fotos que van al PDF. */
export const idsRegistro = (filas: FilaRegistro[]): string[] =>
  [...new Set(filas.flatMap((f) => f.pares.flatMap((p) => [p.antes?.evidenceId, p.despues?.evidenceId])).filter((x): x is string => !!x))];

/** Carga las fotos (de 4 en 4). Un error deja la foto en null: se dibuja "Foto no disponible". */
export async function cargarFotosRegistro(ids: string[], cargar: CargarFoto | undefined): Promise<Map<string, ResultadoFoto>> {
  const out = new Map<string, ResultadoFoto>();
  if (!cargar) {
    ids.forEach((id) => out.set(id, null));
    return out;
  }
  const cola = [...ids];
  const trabajador = async () => {
    for (let id = cola.shift(); id !== undefined; id = cola.shift()) {
      try {
        out.set(id, await cargar(id));
      } catch {
        out.set(id, null);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, cola.length) }, trabajador));
  return out;
}

const fechaCorta = (iso?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

/** Leyenda de la foto: fecha y descripción. */
export const leyendaFoto = (p: PhotoItem): string => [fechaCorta(p.date), p.caption.trim()].filter(Boolean).join(" · ");

/** Lo que el dibujo necesita del generador del PDF. */
export interface LienzoRegistro {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- jsPDF sin tipos.
  doc: any;
  x: number;
  ancho: number;
  getY: () => number;
  setY: (y: number) => void;
  /** Salta de página si no caben h puntos. */
  ensure: (h: number) => void;
}

const ALTO_MAX = 190;
const ALTO_VACIO = 60;
const SEP = 14;

/** Dibuja el registro fotográfico con las imágenes ya cargadas. */
export function dibujarRegistroFotografico(l: LienzoRegistro, filas: FilaRegistro[], fotos: Map<string, FotoCargada | null>): void {
  const { doc, x: M, ancho: CW } = l;
  const colW = (CW - SEP) / 2;
  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const font = (style: "normal" | "bold" | "italic", size: number) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  };

  const altoImagen = (p: PhotoItem | null) => {
    if (!p) return ALTO_VACIO;
    const f = fotos.get(p.evidenceId);
    if (!f || !f.ancho || !f.alto) return ALTO_VACIO * 1.6;
    return Math.min(ALTO_MAX, (colW * f.alto) / f.ancho);
  };
  const leyenda = (p: PhotoItem | null): string[] => {
    if (!p) return [];
    font("normal", 7.4);
    return doc.splitTextToSize(leyendaFoto(p), colW) as string[];
  };

  const recuadro = (x: number, y: number, h: number, texto: string, rgb: RGB) => {
    fill(ZEBRA);
    doc.rect(x, y, colW, h, "F");
    font("italic", 8);
    color(rgb);
    const w = doc.getTextWidth(texto);
    doc.text(texto, x + (colW - w) / 2, y + h / 2 + 3);
  };

  const celda = (p: PhotoItem | null, x: number, y: number, h: number, vacio: string) => {
    if (!p) {
      if (vacio) recuadro(x, y, Math.min(h, ALTO_VACIO), vacio, vacio === TEXTO_PENDIENTE ? GOLD : STEEL);
      return;
    }
    const f = fotos.get(p.evidenceId);
    const hi = altoImagen(p);
    if (f) {
      const wi = Math.min(colW, (hi * f.ancho) / f.alto);
      try {
        doc.addImage(f.dataUrl, f.formato, x + (colW - wi) / 2, y, wi, hi, undefined, "FAST");
      } catch {
        recuadro(x, y, hi, TEXTO_NO_DISPONIBLE, STEEL);
      }
    } else {
      recuadro(x, y, hi, TEXTO_NO_DISPONIBLE, STEEL);
    }
    const lineas = leyenda(p);
    font("normal", 7.4);
    color(STEEL);
    lineas.forEach((t, i) => doc.text(t, x, y + hi + 11 + i * 9));
  };

  const etiquetasColumnas = (y: number) => {
    font("bold", 6.6);
    color(STEEL);
    doc.text("ANTES", M, y + 6);
    doc.text("DESPUÉS", M + colW + SEP, y + 6);
  };
  /** Encabezado corto cuando los pares de un hallazgo siguen en otra página. */
  const ALTO_CONT = 35;
  const continuacion = (e: PhotoLogEntry) => {
    let y = l.getY() + 6;
    font("bold", 9);
    color(NAVY);
    doc.text(`${e.code || e.title} (cont.)`, M, y + 8);
    y += 17;
    etiquetasColumnas(y);
    l.setY(y + 12);
  };

  filas.forEach((fila) => {
    const e = fila.entrada;
    // Encabezado del hallazgo: código, título y nivel de riesgo.
    font("bold", 9);
    const titulo: string[] = doc.splitTextToSize(`${e.code ? `${e.code}  ` : ""}${e.title}`, CW - 90);
    // Mismo alto que se usa abajo: 6 + título + 6 + etiquetas 12.
    const altoEnc = titulo.length * 11 + 24;
    const primerPar = fila.pares[0];
    const altoPar = (p: ParFotos, i: number) => {
      const vacioDespues = fila.pendiente && i === 0 ? ALTO_VACIO : 0;
      const h = Math.max(p.antes ? altoImagen(p.antes) : ALTO_VACIO, p.despues ? altoImagen(p.despues) : vacioDespues || ALTO_VACIO);
      return h + Math.max(leyenda(p.antes).length, leyenda(p.despues).length) * 9 + 18;
    };
    l.ensure(altoEnc + altoPar(primerPar, 0));
    let y = l.getY() + 6;
    font("bold", 9);
    color(NAVY);
    doc.text(titulo, M, y + 8);
    const nivel = SEVERITY_TO_LEVEL[e.severity];
    const etiqueta = `RIESGO ${SEVERITY_LABEL[e.severity].toUpperCase()}`;
    font("bold", 6.8);
    const pw = doc.getTextWidth(etiqueta) + 12;
    fill(LEVEL_RGB[nivel]);
    doc.rect(M + CW - pw, y, pw, 13, "F");
    color([255, 255, 255]);
    doc.text(etiqueta, M + CW - pw + 6, y + 9);
    y += titulo.length * 11 + 6;
    etiquetasColumnas(y);
    y += 12;
    l.setY(y);

    fila.pares.forEach((par, i) => {
      const h = altoPar(par, i);
      const previo = l.getY();
      l.ensure(h);
      if (l.getY() < previo) {
        // Saltó de página: repite código y columnas para no perder la referencia.
        continuacion(e);
        l.ensure(h);
      }
      const top = l.getY();
      const alto = h - 18 - Math.max(leyenda(par.antes).length, leyenda(par.despues).length) * 9;
      celda(par.antes, M, top, alto, TEXTO_SIN_FOTO_PREVIA);
      celda(par.despues, M + colW + SEP, top, alto, fila.pendiente && i === 0 ? TEXTO_PENDIENTE : "");
      l.setY(top + h);
    });

    const yFin = l.getY();
    doc.setDrawColor(RULE[0], RULE[1], RULE[2]);
    doc.setLineWidth(0.4);
    doc.line(M, yFin, M + CW, yFin);
    l.setY(yFin + 10);
    color(INK);
  });
}
