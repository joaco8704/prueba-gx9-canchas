"use client";

import { usePathname, useSearchParams } from "next/navigation";

/** Las opciones de menú que abren una ventana llegan con ?abrir=nombre; al cerrarla se limpia la dirección. */
export function useMenuAction(name: string) {
  const path = usePathname();
  const active = useSearchParams().get("abrir") === name;
  // Sin navegar: con router.replace se perdía lo que se escribía antes de que terminara el cambio de dirección.
  return { active, clear: () => active && window.history.replaceState(null, "", path) };
}
