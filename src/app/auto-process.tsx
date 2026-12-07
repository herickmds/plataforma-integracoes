"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { tickAction } from "./actions";

/** Enquanto houver pendências, aciona o processamento e atualiza a tela a cada 3 segundos. */
export function AutoProcess({ active }: { active: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const loop = async () => {
      await tickAction();
      if (stopped) return;
      router.refresh();
      timer = setTimeout(loop, 3000);
    };
    timer = setTimeout(loop, 1500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [active, router]);

  return null;
}
