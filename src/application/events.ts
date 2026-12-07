import { and, asc, desc, eq, inArray, lt, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { eventLogs, events, records, type EventRow, type EventStatus, type LogLevel } from "@/db/schema";
import { decideOnFailure } from "@/domain/retry";
import { type Envelope, type SourceId } from "@/domain/sources";
import { log } from "@/lib/logger";
import { VISIBILITY_MS, type Queue } from "@/lib/queue";
import { lookupAddress, type AddressLookup } from "@/lib/viacep";
import { handle } from "./handlers";

export interface Deps {
  db: Db;
  queue: Queue;
  lookupAddress?: AddressLookup;
  now?: () => number;
}

async function addLog(db: Db, eventId: string, level: LogLevel, message: string, data?: Record<string, unknown>) {
  await db.insert(eventLogs).values({ eventId, level, message, data: data ?? null });
  log(level, message, { evento: eventId, ...data });
}

/**
 * Recebe um evento: grava, enfileira e responde. O processamento acontece depois.
 * Um evento repetido (mesma origem e chave) não é gravado de novo.
 */
export async function ingest({ db, queue }: Deps, source: SourceId, envelope: Envelope) {
  const [created] = await db
    .insert(events)
    .values({ source, type: envelope.tipo, key: envelope.id, payload: envelope.dados })
    .onConflictDoNothing()
    .returning();

  if (!created) {
    const [existing] = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.source, source), eq(events.key, envelope.id)));
    await addLog(db, existing.id, "aviso", "Entrega repetida ignorada (mesma chave).");
    return { id: existing.id, duplicate: true };
  }

  await addLog(db, created.id, "info", "Evento recebido e colocado na fila.");
  await queue.enqueue(created.id);
  return { id: created.id, duplicate: false };
}

/** Marca o evento como "processando" só se ele ainda puder ser processado. */
async function lock(db: Db, id: string, now: number): Promise<EventRow | undefined> {
  const [event] = await db
    .update(events)
    .set({ status: "processando", attempts: sql`${events.attempts} + 1`, nextAttemptAt: null, updatedAt: new Date(now) })
    .where(
      and(
        eq(events.id, id),
        or(
          inArray(events.status, ["recebido", "aguardando_retentativa"]),
          and(eq(events.status, "processando"), lt(events.updatedAt, new Date(now - VISIBILITY_MS))),
        ),
      ),
    )
    .returning();
  return event;
}

/** Processa o próximo item da fila. Devolve false quando não há nada pronto. */
export async function processNext(deps: Deps): Promise<boolean> {
  const { db, queue } = deps;
  const now = deps.now?.() ?? Date.now();
  const id = await queue.claim(now);
  if (!id) return false;

  const event = await lock(db, id, now);
  if (!event) {
    await queue.ack(id);
    return true;
  }

  const note = (level: LogLevel, message: string, data?: Record<string, unknown>) => addLog(db, id, level, message, data);
  await note("info", `Tentativa ${event.attempts} iniciada.`);

  try {
    await handle({ db, event, note, lookupAddress: deps.lookupAddress ?? lookupAddress });
    await db
      .update(events)
      .set({ status: "processado", lastError: null, processedAt: new Date(now), updatedAt: new Date(now) })
      .where(eq(events.id, id));
    await note("info", "Evento processado.");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const decision = decideOnFailure(error, event.attempts);
    if (decision.retry) {
      const nextAttemptAt = new Date(now + decision.delayMs);
      await db
        .update(events)
        .set({ status: "aguardando_retentativa", lastError: message, nextAttemptAt, updatedAt: new Date(now) })
        .where(eq(events.id, id));
      await queue.enqueue(id, decision.delayMs, now);
      await note("aviso", `${message} Nova tentativa em ${Math.round(decision.delayMs / 1000)} s.`);
    } else {
      await db.update(events).set({ status: "falhou", lastError: message, updatedAt: new Date(now) }).where(eq(events.id, id));
      await note("erro", `${message} Movido para a fila de falhas.`);
    }
  }

  await queue.ack(id);
  return true;
}

/**
 * Devolve à fila eventos que ficaram parados: gravados no banco mas não enfileirados
 * (ex.: Redis indisponível no recebimento) ou retentativas já vencidas há mais de um minuto.
 */
export async function requeueStuck({ db, queue, now }: Deps): Promise<number> {
  const limit = new Date((now?.() ?? Date.now()) - VISIBILITY_MS);
  const stuck = await db
    .select({ id: events.id })
    .from(events)
    .where(
      or(
        and(inArray(events.status, ["recebido", "processando"]), lt(events.updatedAt, limit)),
        and(eq(events.status, "aguardando_retentativa"), lt(events.nextAttemptAt, limit)),
      ),
    )
    .limit(50);
  for (const event of stuck) await queue.enqueue(event.id);
  return stuck.length;
}

/** Processa o que estiver pronto, respeitando um teto para caber no tempo de uma função serverless. */
export async function drain(deps: Deps, max = 10): Promise<number> {
  let processed = 0;
  while (processed < max && (await processNext(deps))) processed++;
  return processed;
}

/** Reprocessamento manual de um evento da fila de falhas. */
export async function reprocess({ db, queue }: Deps, id: string): Promise<boolean> {
  const [event] = await db
    .update(events)
    .set({ status: "recebido", attempts: 0, lastError: null, nextAttemptAt: null, updatedAt: new Date() })
    .where(and(eq(events.id, id), eq(events.status, "falhou")))
    .returning({ id: events.id });
  if (!event) return false;
  await addLog(db, id, "info", "Reprocessamento manual solicitado.");
  await queue.enqueue(id);
  return true;
}

export async function listEvents(db: Db, status?: EventStatus) {
  return db
    .select()
    .from(events)
    .where(status ? eq(events.status, status) : undefined)
    .orderBy(desc(events.receivedAt))
    .limit(50);
}

export async function countByStatus(db: Db): Promise<Partial<Record<EventStatus, number>>> {
  const rows = await db
    .select({ status: events.status, count: sql<number>`count(*)::int` })
    .from(events)
    .groupBy(events.status);
  return Object.fromEntries(rows.map((row) => [row.status, row.count]));
}

export async function getEvent(db: Db, id: string) {
  const [event] = await db.select().from(events).where(eq(events.id, id));
  if (!event) return null;
  const logs = await db.select().from(eventLogs).where(eq(eventLogs.eventId, id)).orderBy(asc(eventLogs.id));
  const [record] = await db
    .select()
    .from(records)
    .where(and(eq(records.source, event.source), eq(records.key, event.key)));
  return { event, logs, record: record ?? null };
}

export async function clearAll({ db, queue }: Deps) {
  await db.delete(events);
  await db.delete(records);
  await queue.clear();
}
