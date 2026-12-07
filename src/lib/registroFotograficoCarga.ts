// Carga de las fotos del registro fotográfico al generar el PDF: busca la
// evidencia por id, vuelve a revisar que se pueda publicar (activa, imagen y
// sin datos personales), pide una URL firmada del bucket privado y prepara la
// imagen para jsPDF (JPEG o PNG, reducida para que el PDF no pese de más).
import { clienteMdesr, esFotoPublicable, urlEvidencia, type Evidencia } from "@/lib/mdesr";
import { FOTO_EXCLUIDA, type CargarFoto, type FotoCargada } from "@/lib/registroFotograficoPdf";

export const LADO_MAX = 1600;
export const CALIDAD_JPEG = 0.8;
/** PNG por debajo de este peso y del lado máximo se inserta tal cual. */
const PESO_DIRECTO = 900 * 1024;

const leerDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error ?? new Error("No se pudo leer la imagen"));
    fr.readAsDataURL(blob);
  });

const abrirImagen = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Formato de imagen no compatible"));
    img.src = url;
  });

/**
 * Convierte la imagen a algo que jsPDF entiende. Solo el PNG chico va directo;
 * lo demás (JPEG, WebP, GIF, BMP o fotos grandes) pasa por un canvas y sale
 * como JPEG de lado máximo LADO_MAX. El JPEG siempre se vuelve a codificar
 * porque el navegador aplica la orientación EXIF al dibujar y jsPDF no: una
 * foto vertical del celular saldría girada.
 */
export async function prepararImagen(blob: Blob): Promise<FotoCargada> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await abrirImagen(url);
    const ancho = img.naturalWidth || img.width;
    const alto = img.naturalHeight || img.height;
    if (!ancho || !alto) throw new Error("Imagen vacía");
    const tipo = blob.type.toLowerCase();
    const directo = tipo === "image/png" && Math.max(ancho, alto) <= LADO_MAX && blob.size <= PESO_DIRECTO;
    if (directo) return { dataUrl: await leerDataUrl(blob), formato: "PNG", ancho, alto };
    const escala = Math.min(1, LADO_MAX / Math.max(ancho, alto));
    const w = Math.max(1, Math.round(ancho * escala));
    const h = Math.max(1, Math.round(alto * escala));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Sin canvas");
    // Fondo blanco: el JPEG no tiene transparencia.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return { dataUrl: canvas.toDataURL("image/jpeg", CALIDAD_JPEG), formato: "JPEG", ancho: w, alto: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Cargador para previewDocumentPdf: FOTO_EXCLUIDA si la evidencia ya no se
 * puede publicar (retirada, con datos personales, borrada o no es imagen), así
 * no se imprime ni su leyenda; null si no se pudo bajar.
 */
export function crearCargadorFotos(sb = clienteMdesr()): CargarFoto {
  return async (evidenceId) => {
    try {
      const { data, error } = await sb
        .from("evidence")
        .select("id, storage_path, mime_type, status, contains_personal_data")
        .eq("id", evidenceId)
        .limit(1);
      const ev = (data?.[0] ?? null) as Pick<Evidencia, "storage_path" | "mime_type" | "status" | "contains_personal_data"> | null;
      if (error) return null;
      if (!ev || !esFotoPublicable(ev)) return FOTO_EXCLUIDA;
      const res = await fetch(await urlEvidencia(sb, ev.storage_path, 120));
      if (!res.ok) return null;
      return await prepararImagen(await res.blob());
    } catch {
      return null;
    }
  };
}
