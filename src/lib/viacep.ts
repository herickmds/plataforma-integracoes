import { PermanentError } from "@/domain/retry";

export interface Address {
  logradouro: string;
  bairro: string;
  cidade: string;
  uf: string;
}

export type AddressLookup = (cep: string) => Promise<Address>;

/** Consulta a API pública ViaCEP. Erros de rede e 5xx são temporários; CEP inexistente é permanente. */
export const lookupAddress: AddressLookup = async (cep) => {
  const response = await fetch(`https://viacep.com.br/ws/${encodeURIComponent(cep)}/json/`, {
    signal: AbortSignal.timeout(5_000),
    cache: "no-store",
  });
  if (response.status === 400) throw new PermanentError("CEP em formato inválido.");
  if (!response.ok) throw new Error(`ViaCEP respondeu ${response.status}.`);
  const body = (await response.json()) as Record<string, string> & { erro?: unknown };
  if (body.erro) throw new PermanentError(`CEP ${cep} não encontrado.`);
  return { logradouro: body.logradouro, bairro: body.bairro, cidade: body.localidade, uf: body.uf };
};
