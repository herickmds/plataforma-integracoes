import type { LogLevel } from "@/db/schema";

/** Log estruturado em JSON, uma linha por acontecimento. */
export function log(level: LogLevel, message: string, data: Record<string, unknown> = {}) {
  if (process.env.NODE_ENV === "test") return;
  const line = JSON.stringify({ momento: new Date().toISOString(), nivel: level, mensagem: message, ...data });
  if (level === "erro") console.error(line);
  else console.log(line);
}
