// Une el texto de ayuda de un campo con su control (aria-describedby), para
// que el lector de pantalla lo lea al enfocar el campo.
import { Fragment, cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";

const CONTROLES = new Set(["input", "textarea", "select", "button"]);

/** Devuelve el id de la ayuda y el hijo con aria-describedby agregado. */
export function useAyudaCampo(ayuda: ReactNode, children: ReactNode, idDado?: string) {
  const generado = useId();
  const ayudaId = idDado ?? `${generado}-ayuda`;
  if (!ayuda || idDado || !isValidElement(children) || children.type === Fragment) return { ayudaId, hijo: children };
  // Solo controles: un contenedor (div) con varios campos no recibe la descripción.
  if (typeof children.type === "string" && !CONTROLES.has(children.type)) return { ayudaId, hijo: children };
  const el = children as ReactElement<{ "aria-describedby"?: string }>;
  const previo = el.props["aria-describedby"];
  return { ayudaId, hijo: cloneElement(el, { "aria-describedby": previo ? `${previo} ${ayudaId}` : ayudaId }) };
}
