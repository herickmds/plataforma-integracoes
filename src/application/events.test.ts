import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "@/db/client";
import { records } from "@/db/schema";
import { MemoryQueue } from "@/lib/queue";
import { MAX_ATTEMPTS, PermanentError } from "@/domain/retry";
import type { AddressLookup } from "@/lib/viacep";
import { drain, getEvent, ingest, processNext, reprocess, requeueStuck, type Deps } from "./events";

const address = { logradouro: "Rua A", bairro: "Centro", cidade: "Vitória", uf: "ES" };

let db: Db;
let queue: MemoryQueue;
let clock: number;
let lookup: AddressLookup;
let deps: Deps;

beforeEach(async () => {
  db = await createTestDb();
  queue = new MemoryQueue();
  clock = Date.now();
  lookup = async () => address;
  deps = { db, queue, now: () => clock, lookupAddress: (cep) => lookup(cep) };
});

const payment = (id: string, simular?: string) => ({
  id,
  tipo: "pagamento.confirmado",
  dados: { pedido: "PED-1", valorCentavos: 1000, metodo: "pix", simular },
});

const order = (id: string) => ({ id, tipo: "pedido.criado", dados: { pedido: "PED-2", cep: "29010002", valorCentavos: 500 } });

describe("processamento de eventos", () => {
  it("processa depois do recebimento, consultando a API externa", async () => {
    const { id } = await ingest(deps, "loja", order("a"));
    expect((await getEvent(db, id))?.event.status).toBe("recebido");
    await drain(deps);
    const result = await getEvent(db, id);
    expect(result?.event.status).toBe("processado");
    expect(result?.record?.data).toMatchObject({ endereco: { cidade: "Vitória" } });
  });

  it("ignora entrega repetida com a mesma chave", async () => {
    const first = await ingest(deps, "pagamentos", payment("a"));
    const second = await ingest(deps, "pagamentos", payment("a"));
    expect(second).toEqual({ id: first.id, duplicate: true });
    await drain(deps);
    expect(await db.select().from(records)).toHaveLength(1);
  });

  it("repete falhas temporárias com atraso e depois conclui", async () => {
    const { id } = await ingest(deps, "pagamentos", payment("a", "falha_temporaria"));
    await drain(deps);
    expect((await getEvent(db, id))?.event.status).toBe("aguardando_retentativa");
    expect(await processNext(deps)).toBe(false); // ainda não venceu o atraso

    for (let i = 0; i < 2; i++) {
      clock += 60_000;
      await drain(deps);
    }
    const { event } = (await getEvent(db, id))!;
    expect(event.status).toBe("processado");
    expect(event.attempts).toBe(3);
  });

  it(`move para a fila de falhas depois de ${MAX_ATTEMPTS} tentativas`, async () => {
    lookup = async () => {
      throw new Error("API fora do ar");
    };
    const { id } = await ingest(deps, "loja", order("a"));
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) {
      clock += 10 * 60_000;
      await drain(deps);
    }
    const { event } = (await getEvent(db, id))!;
    expect(event.status).toBe("falhou");
    expect(event.attempts).toBe(MAX_ATTEMPTS);
  });

  it("não repete erro permanente e permite reprocessar manualmente", async () => {
    lookup = async () => {
      throw new PermanentError("CEP não encontrado");
    };
    const { id } = await ingest(deps, "loja", order("a"));
    await drain(deps);
    expect((await getEvent(db, id))?.event).toMatchObject({ status: "falhou", attempts: 1 });

    lookup = async () => address;
    expect(await reprocess(deps, id)).toBe(true);
    await drain(deps);
    expect((await getEvent(db, id))?.event.status).toBe("processado");
    expect(await reprocess(deps, id)).toBe(false); // só falhas podem ser reprocessadas
  });

  it("trata tipo sem processador e payload inválido como falha permanente", async () => {
    const a = await ingest(deps, "loja", { id: "a", tipo: "desconhecido", dados: {} });
    const b = await ingest(deps, "loja", { id: "b", tipo: "pedido.criado", dados: { pedido: "x" } });
    await drain(deps);
    expect((await getEvent(db, a.id))?.event.status).toBe("falhou");
    expect((await getEvent(db, b.id))?.event.status).toBe("falhou");
  });

  it("recupera eventos gravados que não chegaram à fila", async () => {
    const { id } = await ingest(deps, "pagamentos", payment("a"));
    await queue.clear();
    clock += 5 * 60_000;
    expect(await requeueStuck(deps)).toBe(1);
    await drain(deps);
    expect((await getEvent(db, id))?.event.status).toBe("processado");
  });
});
