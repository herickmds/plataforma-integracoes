import { index, integer, jsonb, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const statusEnum = pgEnum("status_evento", [
  "recebido",
  "processando",
  "aguardando_retentativa",
  "processado",
  "falhou",
]);

export const levelEnum = pgEnum("nivel_log", ["info", "aviso", "erro"]);

export const events = pgTable(
  "eventos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("origem").notNull(),
    type: text("tipo").notNull(),
    /** Chave de idempotência enviada pela origem. */
    key: text("chave").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: statusEnum("status").notNull().default("recebido"),
    attempts: integer("tentativas").notNull().default(0),
    lastError: text("ultimo_erro"),
    nextAttemptAt: timestamp("proxima_tentativa_em", { withTimezone: true }),
    receivedAt: timestamp("recebido_em", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("atualizado_em", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processado_em", { withTimezone: true }),
  },
  (t) => [uniqueIndex("eventos_origem_chave").on(t.source, t.key), index("eventos_status").on(t.status)],
);

export const eventLogs = pgTable(
  "logs_evento",
  {
    id: serial("id").primaryKey(),
    eventId: uuid("evento_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    level: levelEnum("nivel").notNull(),
    message: text("mensagem").notNull(),
    data: jsonb("dados").$type<Record<string, unknown>>(),
    createdAt: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("logs_evento_id").on(t.eventId)],
);

/** Efeito final de um evento no "sistema de destino". Único por chave: reprocessar não duplica. */
export const records = pgTable(
  "registros",
  {
    id: serial("id").primaryKey(),
    source: text("origem").notNull(),
    key: text("chave").notNull(),
    type: text("tipo").notNull(),
    data: jsonb("dados").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("registros_origem_chave").on(t.source, t.key)],
);

export type EventRow = typeof events.$inferSelect;
export type EventStatus = EventRow["status"];
export type LogLevel = (typeof eventLogs.$inferSelect)["level"];
