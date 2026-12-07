import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { events } from "@/db/schema";
import type { Envelope, SourceId } from "@/domain/sources";
import { clearAll, drain, ingest, type Deps } from "./events";

/** Cenários prontos do painel. O visitante escolhe um; nenhum dado digitado por ele é armazenado. */
export const scenarios = {
  pedido: { label: "Pedido novo", hint: "Consulta o endereço na API ViaCEP" },
  pagamento: { label: "Pagamento confirmado", hint: "Processa na primeira tentativa" },
  instavel: { label: "Destino instável", hint: "Falha 2 vezes e se recupera sozinho" },
  invalido: { label: "CEP inexistente", hint: "Vai para a fila de falhas" },
} as const;

export type ScenarioId = keyof typeof scenarios;

export function isScenario(value: string): value is ScenarioId {
  return Object.hasOwn(scenarios, value);
}

export function buildScenario(id: ScenarioId): { source: SourceId; envelope: Envelope } {
  const key = `evt_${randomUUID().slice(0, 12)}`;
  const pedido = `PED-${Math.floor(1000 + Math.random() * 9000)}`;
  const valorCentavos = Math.floor(2_000 + Math.random() * 80_000);
  if (id === "pagamento" || id === "instavel") {
    const simular = id === "instavel" ? "falha_temporaria" : undefined;
    return {
      source: "pagamentos",
      envelope: { id: key, tipo: "pagamento.confirmado", dados: { pedido, valorCentavos, metodo: "pix", simular } },
    };
  }
  // CEPs públicos de Vitória (ES); 99999999 não existe.
  const cep = id === "invalido" ? "99999999" : "29010002";
  return { source: "loja", envelope: { id: key, tipo: "pedido.criado", dados: { pedido, cep, valorCentavos } } };
}

/** Teto de eventos recebidos por minuto pela demonstração pública. */
export const DEMO_LIMIT_PER_MINUTE = 20;

export async function demoLimitReached({ db }: Deps): Promise<boolean> {
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(events)
    .where(sql`${events.receivedAt} > now() - interval '1 minute'`);
  return total >= DEMO_LIMIT_PER_MINUTE;
}

/** Apaga tudo e deixa um exemplo de cada cenário já processado. */
export async function resetDemo(deps: Deps) {
  await clearAll(deps);
  for (const id of Object.keys(scenarios) as ScenarioId[]) {
    const { source, envelope } = buildScenario(id);
    await ingest(deps, source, envelope);
  }
  await drain(deps);
}
