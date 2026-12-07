import { after, NextResponse, type NextRequest } from "next/server";
import { demoLimitReached } from "@/application/demo";
import { drain, ingest } from "@/application/events";
import { sourceSecret, verifySignature } from "@/domain/signature";
import { envelopeSchema, isSource } from "@/domain/sources";
import { getDeps, masterSecret } from "@/lib/deps";
import { log } from "@/lib/logger";

const MAX_BYTES = 10_000;

function error(status: number, code: string, message: string) {
  return NextResponse.json({ erro: { codigo: code, mensagem: message } }, { status });
}

/** Recebe, valida e enfileira. Responde 202 antes de processar. */
export async function POST(request: NextRequest, context: RouteContext<"/api/webhooks/[origem]">) {
  const { origem } = await context.params;
  if (!isSource(origem)) return error(404, "origem_desconhecida", "Origem de webhook não cadastrada.");

  const body = await request.text();
  if (Buffer.byteLength(body) > MAX_BYTES) return error(413, "corpo_grande", "Corpo acima de 10 KB.");

  const check = verifySignature({
    secret: sourceSecret(masterSecret(), origem),
    body,
    signature: request.headers.get("x-assinatura"),
    timestamp: request.headers.get("x-timestamp"),
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (check !== "ok") {
    log("aviso", "Webhook recusado.", { origem, motivo: check });
    return error(401, `assinatura_${check}`, "Assinatura ausente, expirada ou inválida.");
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return error(400, "json_invalido", "Corpo da requisição não é um JSON válido.");
  }
  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) return error(400, "entrada_invalida", "Envie id, tipo e dados.");

  const deps = await getDeps();
  if (await demoLimitReached(deps)) return error(429, "limite_excedido", "Limite da demonstração: tente em um minuto.");

  const result = await ingest(deps, origem, envelope.data);
  after(() => drain(deps));
  return NextResponse.json({ dados: { id: result.id, duplicado: result.duplicate } }, { status: result.duplicate ? 200 : 202 });
}
