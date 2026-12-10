"use client";

import { useEffect } from "react";

export const MENSAJE_CAMBIOS = "Tienes cambios sin guardar. ¿Salir y perderlos?";

/** Asks before leaving the page (reload, close or in-app link) with unsaved work. */
export function useAvisoCambios(pendiente: boolean) {
  useEffect(() => {
    if (!pendiente) return;
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault();
    // The App Router has no navigation guard: stop the link click itself
    const alNavegar = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      if (a.pathname === location.pathname || a.pathname.startsWith("/api/")) return;
      if (!window.confirm(MENSAJE_CAMBIOS)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", alSalir);
    document.addEventListener("click", alNavegar, true);
    return () => {
      window.removeEventListener("beforeunload", alSalir);
      document.removeEventListener("click", alNavegar, true);
    };
  }, [pendiente]);
}
