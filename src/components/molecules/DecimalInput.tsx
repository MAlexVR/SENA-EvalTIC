"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { leerDecimal, textoDecimal } from "@/lib/detalle-respuesta";
import { cn } from "@/lib/utils";

/**
 * Number typed with comma or point. A native number input depends on the
 * browser locale and silently drops the other separator.
 */
export function DecimalInput({
  value,
  onValue,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> & {
  value: number | undefined;
  onValue: (value: number | undefined) => void;
}) {
  const [texto, setTexto] = useState(
    value !== undefined && Number.isFinite(value) ? textoDecimal(value) : "",
  );
  const invalido = texto.trim() !== "" && leerDecimal(texto) === undefined;

  return (
    <div>
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={texto}
        aria-invalid={invalido}
        className={cn("tabular-nums", className)}
        onChange={(e) => {
          setTexto(e.target.value);
          onValue(leerDecimal(e.target.value));
        }}
      />
      {invalido && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          Escribe solo el número, con coma o punto para los decimales y sin separador de miles.
        </p>
      )}
    </div>
  );
}
