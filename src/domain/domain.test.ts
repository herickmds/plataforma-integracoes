import { describe, expect, it } from "vitest";
import { decideOnFailure, PermanentError, retryDelayMs } from "./retry";
import { sign, sourceSecret, verifySignature } from "./signature";

describe("retentativas", () => {
  it("dobra o intervalo e respeita o teto", () => {
    const noJitter = () => 0;
    expect([1, 2, 3].map((n) => retryDelayMs(n, noJitter))).toEqual([5000, 10000, 20000]);
    expect(retryDelayMs(30, noJitter)).toBe(300_000);
  });

  it("não repete erro permanente nem passa do máximo", () => {
    expect(decideOnFailure(new PermanentError("x"), 1)).toEqual({ retry: false });
    expect(decideOnFailure(new Error("x"), 5)).toEqual({ retry: false });
    expect(decideOnFailure(new Error("x"), 1).retry).toBe(true);
  });
});

describe("assinatura do webhook", () => {
  const secret = sourceSecret("mestre", "loja");
  const body = '{"id":"1"}';
  const check = (patch: Partial<Parameters<typeof verifySignature>[0]> = {}) =>
    verifySignature({ secret, body, signature: sign(secret, 1000, body), timestamp: "1000", nowSeconds: 1010, ...patch });

  it("aceita assinatura correta", () => expect(check()).toBe("ok"));
  it("recusa corpo alterado", () => expect(check({ body: '{"id":"2"}' })).toBe("invalida"));
  it("recusa requisição antiga", () => expect(check({ nowSeconds: 5000 })).toBe("expirada"));
  it("recusa sem assinatura", () => expect(check({ signature: null })).toBe("ausente"));
  it("usa um segredo diferente por origem", () => expect(sourceSecret("mestre", "pagamentos")).not.toBe(secret));
});
