"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { buildScenario, demoLimitReached, isScenario } from "@/application/demo";
import { drain, ingest, reprocess, requeueStuck } from "@/application/events";
import { getDeps } from "@/lib/deps";

export interface ActionState {
  message?: string;
}

export async function sendScenarioAction(_: ActionState, formData: FormData): Promise<ActionState> {
  const scenario = String(formData.get("cenario"));
  if (!isScenario(scenario)) return { message: "Cenário desconhecido." };
  const deps = await getDeps();
  if (await demoLimitReached(deps)) return { message: "Limite da demonstração: tente de novo em um minuto." };
  const { source, envelope } = buildScenario(scenario);
  await ingest(deps, source, envelope);
  after(() => drain(deps));
  revalidatePath("/");
  return {};
}

/** Chamado pelo painel enquanto há eventos pendentes: processa o que já pode rodar. */
export async function tickAction(): Promise<void> {
  const deps = await getDeps();
  await requeueStuck(deps);
  if (await drain(deps)) revalidatePath("/", "layout");
}

export async function reprocessAction(formData: FormData): Promise<void> {
  const id = z.uuid().parse(formData.get("id"));
  const deps = await getDeps();
  await reprocess(deps, id);
  after(() => drain(deps));
  revalidatePath("/", "layout");
}
