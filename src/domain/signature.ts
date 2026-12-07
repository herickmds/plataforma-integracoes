import { createHmac, timingSafeEqual } from "node:crypto";

/** Janela aceita entre o horário assinado e o recebimento, para impedir repetição de requisições antigas. */
export const TOLERANCE_SECONDS = 300;

/** Cada origem tem um segredo próprio, derivado do segredo mestre. */
export function sourceSecret(masterSecret: string, source: string): string {
  return createHmac("sha256", masterSecret).update(`webhook:${source}`).digest("hex");
}

export function sign(secret: string, timestamp: number, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

export type SignatureCheck = "ok" | "ausente" | "expirada" | "invalida";

export function verifySignature(input: {
  secret: string;
  body: string;
  signature: string | null;
  timestamp: string | null;
  nowSeconds: number;
}): SignatureCheck {
  if (!input.signature || !input.timestamp) return "ausente";
  const timestamp = Number(input.timestamp);
  if (!Number.isInteger(timestamp) || Math.abs(input.nowSeconds - timestamp) > TOLERANCE_SECONDS) return "expirada";
  const expected = Buffer.from(sign(input.secret, timestamp, input.body));
  const received = Buffer.from(input.signature);
  return expected.length === received.length && timingSafeEqual(expected, received) ? "ok" : "invalida";
}
