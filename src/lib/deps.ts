import { getDb } from "@/db/client";
import type { Deps } from "@/application/events";
import { getQueue } from "./queue";

export async function getDeps(): Promise<Deps> {
  return { db: await getDb(), queue: getQueue() };
}

export function masterSecret(): string {
  const secret = process.env.WEBHOOK_SECRET;
  if (process.env.NODE_ENV === "production" && (!secret || secret.length < 32)) {
    throw new Error("WEBHOOK_SECRET ausente ou curto demais (mínimo de 32 caracteres).");
  }
  return secret ?? "segredo-local-de-desenvolvimento-nao-usar-em-producao";
}
