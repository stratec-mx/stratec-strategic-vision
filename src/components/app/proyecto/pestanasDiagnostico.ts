// Pestañas del expediente del diagnóstico (paso 3 del proyecto). La abierta
// puede viajar en ?pestana= para ligar directo, por ejemplo, al Flujo.
export const PESTANAS_DIAGNOSTICO = [
  { id: "ficha", label: "Ficha" },
  { id: "cuestionario", label: "Cuestionario" },
  { id: "pestel", label: "PESTEL" },
  { id: "amenazas", label: "Amenazas y escenarios" },
  { id: "hallazgos", label: "Hallazgos" },
  { id: "percepcion", label: "Percepción" },
  { id: "evidencias", label: "Evidencias" },
  { id: "flujo", label: "Flujo" },
] as const;
export type IdPestana = (typeof PESTANAS_DIAGNOSTICO)[number]["id"];
export const esPestana = (x: string | null | undefined): x is IdPestana => PESTANAS_DIAGNOSTICO.some((p) => p.id === x);
