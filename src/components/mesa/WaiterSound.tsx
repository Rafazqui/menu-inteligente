"use client";

import { useEffect, useRef } from "react";
import { useAlertaSonido } from "@/provider/AlertaSonido";
import { useMesa } from "./MesaProvider";

/**
 * Avisa con un sonido cuando el mesero ya va para la mesa.
 *
 * Vive en el layout de `/mesa`, no en una pantalla: así suena aunque el cliente
 * se haya ido al menú, a la ludoteca o a los minijuegos mientras espera.
 */
export function WaiterSound() {
  const { state } = useMesa();
  const { play, unlock } = useAlertaSonido();

  useEffect(() => {
    const onPointerDown = () => unlock();
    document.addEventListener("pointerdown", onPointerDown, { once: true });
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [unlock]);

  const attending = state.requests
    .filter((r) => (r.type === "waiter" || r.type === "bill") && r.status === "attending")
    .map((r) => r.id)
    .join(",");
  const seen = useRef<Set<number> | null>(null);

  useEffect(() => {
    const ids = attending ? attending.split(",").map(Number) : [];
    if (seen.current === null) {
      seen.current = new Set(ids);
      return;
    }
    if (ids.some((id) => !seen.current!.has(id))) play();
    seen.current = new Set(ids);
  }, [attending, play]);

  return null;
}
