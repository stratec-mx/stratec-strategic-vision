// Dibujito de cada tipo de puerta o abertura, como se ve en planta (para el menú de tipos).
import type { ClaseAbertura } from "@/lib/plano/croquis";

const TRAZOS: Record<ClaseAbertura, string> = {
  // Muro a los lados, hoja abierta a 90° y su arco.
  abatible: "M2 20h4M18 20h4M6 20V8M6 8a12 12 0 0 1 12 12",
  doble: "M1 20h3M20 20h3M4 20v-8M4 12a8 8 0 0 1 8 8M20 20v-8M20 12a8 8 0 0 0 -8 8",
  // Hoja paralela al muro y flecha de hacia dónde corre.
  corrediza: "M2 18h20M6 14h10M14 11l3 3-3 3",
  porton_corredizo: "M1 18h22M3 14h15M16 10.5l3.5 3.5-3.5 3.5",
  porton_abatible: "M1 20h2M21 20h2M3 20l6-9M3 20a10 10 0 0 1 6-9M21 20l-6-9M21 20a10 10 0 0 0 -6-9",
  // Cortina metálica: línea de tablillas.
  cortina: "M2 17h20M4 13v8M8 13v8M12 13v8M16 13v8M20 13v8",
  ventana: "M2 15h20M2 19h20M2 13v8M22 13v8M12 15v4",
  barandal: "M2 12h20M3 12v9M9 12v9M15 12v9M21 12v9",
};

export function IconoAbertura({ clase, tam = 18 }: { clase: ClaseAbertura; tam?: number }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={TRAZOS[clase]} />
    </svg>
  );
}
