import type { Db } from "@/db/client";
import { records, type EventRow, type LogLevel } from "@/db/schema";
import { PermanentError } from "@/domain/retry";
import { isSource, schemaFor } from "@/domain/sources";
import type { AddressLookup } from "@/lib/viacep";

export interface HandlerContext {
  db: Db;
  event: EventRow;
  lookupAddress: AddressLookup;
  note: (level: LogLevel, message: string, data?: Record<string, unknown>) => Promise<void>;
}

type Data = Record<string, unknown> & { simular?: string };

/** Falhas pedidas pelo próprio evento de demonstração: temporária falha nas duas primeiras tentativas. */
function simulateFailure(data: Data, attempt: number) {
  if (data.simular === "falha_permanente") throw new PermanentError("Falha permanente simulada pelo evento.");
  if (data.simular === "falha_temporaria" && attempt <= 2) throw new Error("Sistema de destino indisponível (simulado).");
}

/** Grava o efeito do evento uma única vez, mesmo que ele seja processado de novo. */
async function save({ db, event, note }: HandlerContext, data: Record<string, unknown>) {
  const inserted = await db
    .insert(records)
    .values({ source: event.source, key: event.key, type: event.type, data })
    .onConflictDoNothing()
    .returning({ id: records.id });
  await note("info", inserted.length ? "Registro gravado no destino." : "Registro já existia: nada foi duplicado.");
}

export async function handle(context: HandlerContext): Promise<void> {
  const { event } = context;
  const schema = isSource(event.source) ? schemaFor(event.source, event.type) : null;
  if (!schema) throw new PermanentError(`Nenhum processador para ${event.source}/${event.type}.`);
  const parsed = schema.safeParse(event.payload);
  if (!parsed.success) throw new PermanentError(`Payload inválido: ${parsed.error.issues[0].message}`);

  const data = parsed.data as Data;
  simulateFailure(data, event.attempts);

  if (event.type === "pedido.criado") {
    const address = await context.lookupAddress(String(data.cep));
    await context.note("info", "Endereço consultado na API ViaCEP.", { cidade: address.cidade, uf: address.uf });
    await save(context, { pedido: data.pedido, valorCentavos: data.valorCentavos, endereco: address });
    return;
  }

  await save(context, { pedido: data.pedido, valorCentavos: data.valorCentavos, metodo: data.metodo });
}
