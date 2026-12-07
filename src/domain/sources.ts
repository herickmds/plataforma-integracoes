import { z } from "zod";

/** Falha provocada de propósito, para demonstrar retentativas e a fila de falhas. */
const simulate = z.enum(["falha_temporaria", "falha_permanente"]).optional();

export const sources = {
  loja: {
    label: "Loja virtual",
    types: {
      "pedido.criado": z.object({
        pedido: z.string().min(1).max(40),
        cep: z.string().regex(/^\d{8}$/, "CEP com 8 dígitos."),
        valorCentavos: z.number().int().positive(),
        simular: simulate,
      }),
    },
  },
  pagamentos: {
    label: "Gateway de pagamentos",
    types: {
      "pagamento.confirmado": z.object({
        pedido: z.string().min(1).max(40),
        valorCentavos: z.number().int().positive(),
        metodo: z.enum(["pix", "cartao", "boleto"]),
        simular: simulate,
      }),
    },
  },
} as const;

export type SourceId = keyof typeof sources;

export function isSource(value: string): value is SourceId {
  return Object.hasOwn(sources, value);
}

export function schemaFor(source: SourceId, type: string): z.ZodType | null {
  const types = sources[source].types as Record<string, z.ZodType>;
  return Object.hasOwn(types, type) ? types[type] : null;
}

/** Corpo aceito pelo webhook. `id` é a chave de idempotência. */
export const envelopeSchema = z.object({
  id: z.string().min(1).max(80),
  tipo: z.string().min(1).max(60),
  dados: z.record(z.string(), z.unknown()),
});
export type Envelope = z.infer<typeof envelopeSchema>;
