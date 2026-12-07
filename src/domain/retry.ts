export const MAX_ATTEMPTS = 5;
const BASE_DELAY_MS = 5_000;
const MAX_DELAY_MS = 5 * 60_000;

/** Backoff exponencial com até 20% de variação, para falhas simultâneas não voltarem juntas. */
export function retryDelayMs(attempt: number, random: () => number = Math.random): number {
  const exponential = Math.min(BASE_DELAY_MS * 2 ** (attempt - 1), MAX_DELAY_MS);
  return Math.round(exponential * (1 + 0.2 * random()));
}

/** Falha que não adianta repetir (payload inválido, recurso inexistente). Vai direto para a fila de falhas. */
export class PermanentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PermanentError";
  }
}

export type FailureDecision = { retry: true; delayMs: number } | { retry: false };

export function decideOnFailure(error: unknown, attempt: number, random?: () => number): FailureDecision {
  if (error instanceof PermanentError || attempt >= MAX_ATTEMPTS) return { retry: false };
  return { retry: true, delayMs: retryDelayMs(attempt, random) };
}
