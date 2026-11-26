// Lista de opciones con "Otro (escribir)…": se elige de la lista y solo se escribe lo que no está.
import { useEffect, useState } from "react";
import { List } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { GrupoOpciones } from "@/lib/documentCatalogos";

const VACIO = "__vacio__";
const OTRO = "__otro__";

export const OpcionesConOtro = ({
  valor, opciones, grupos, onCambio, placeholder, className, etiqueta,
}: {
  valor: string;
  opciones?: string[];
  grupos?: GrupoOpciones[];
  onCambio: (v: string) => void;
  placeholder: string;
  className?: string;
  etiqueta?: string;
}) => {
  const todas = grupos ? grupos.flatMap((g) => g.opciones) : opciones ?? [];
  const enLista = !valor || todas.includes(valor);
  const sinLista = todas.length === 0;
  const [libre, setLibre] = useState(!enLista || sinLista);
  useEffect(() => { if (!enLista) setLibre(true); }, [enLista]);

  if (libre || sinLista)
    return (
      <div className={`flex gap-1 ${className ?? ""}`}>
        <Input className="rounded-none" autoFocus={!sinLista && !valor} value={valor} placeholder={sinLista ? etiqueta ?? placeholder : `${placeholder} (escribir)`} aria-label={etiqueta ?? placeholder} onChange={(e) => onCambio(e.target.value)} />
        {!sinLista && (<button
          type="button"
          title="Elegir de la lista"
          aria-label="Elegir de la lista"
          onClick={() => { setLibre(false); if (!todas.includes(valor)) onCambio(""); }}
          className="shrink-0 border border-input px-2 text-steel hover:text-navy"
        >
          <List className="h-4 w-4" />
        </button>)}
      </div>
    );

  return (
    <div className={className}>
      <Select value={valor || VACIO} onValueChange={(v) => { if (v === OTRO) { setLibre(true); onCambio(""); } else onCambio(v === VACIO ? "" : v); }}>
        <SelectTrigger className="rounded-none" aria-label={etiqueta ?? placeholder}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={VACIO}><span className="text-steel">{placeholder}</span></SelectItem>
          {grupos
            ? grupos.map((g) => (
                <SelectGroup key={g.titulo}>
                  <SelectLabel>{g.titulo}</SelectLabel>
                  {g.opciones.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectGroup>
              ))
            : todas.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          <SelectItem value={OTRO}>Otro (escribir)…</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
};
