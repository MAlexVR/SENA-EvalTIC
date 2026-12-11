"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/molecules/ConfirmDialog";
import { Check, Copy } from "lucide-react";

interface Props {
  codigo: string | null;
  disabled: boolean;
  onCambiar: (accion: "regenerar" | "quitar") => unknown;
}

const boton = "h-6 px-1.5 text-[11px]";

/** The code of one assignment, as its instructor manages it. */
export function CodigoSesion({ codigo, disabled, onCambiar }: Props) {
  const [copiado, setCopiado] = useState(false);

  if (!codigo) {
    return (
      <div className="flex flex-wrap items-center gap-1 text-[11px] text-amber-700">
        <span className="font-semibold">Sin código de sesión</span>
        <Button
          variant="ghost"
          size="sm"
          className={`${boton} text-sena-blue`}
          disabled={disabled}
          onClick={() => onCambiar("regenerar")}
        >
          Activar código
        </Button>
      </div>
    );
  }

  const copiar = async () => {
    await navigator.clipboard?.writeText(codigo);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-[11px] text-sena-gray-dark/70">Código:</span>
      <span className="font-mono text-sm font-bold tracking-widest text-sena-blue select-all">
        {codigo}
      </span>
      <Button
        variant="ghost"
        size="sm"
        className={`${boton} text-sena-blue gap-1`}
        onClick={copiar}
      >
        {copiado ? <Check size={12} /> : <Copy size={12} />}
        {copiado ? "Copiado" : "Copiar"}
      </Button>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" className={`${boton} text-sena-blue`} disabled={disabled}>
            Cambiar
          </Button>
        }
        title="¿Generar un código nuevo?"
        description="El código actual deja de servir para entrar y para abrir informes, también los de evaluaciones ya presentadas. Anuncia el nuevo a tus aprendices."
        confirmLabel="Sí, generar"
        onConfirm={() => onCambiar("regenerar")}
      />
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" className={`${boton} text-red-600`} disabled={disabled}>
            Desactivar
          </Button>
        }
        title="¿Desactivar el código?"
        description="Sin código, cualquiera que conozca la ficha y el documento de un aprendiz puede ver sus datos, abrir sus informes y presentar en su nombre."
        confirmLabel="Sí, desactivar"
        onConfirm={() => onCambiar("quitar")}
      />
    </div>
  );
}
