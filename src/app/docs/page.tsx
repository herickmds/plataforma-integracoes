import type { Metadata } from "next";

export const metadata: Metadata = { title: "Webhooks" };

const signingExample = `import { createHmac } from "node:crypto";

const secret = process.env.SEGREDO_DA_ORIGEM;
const body = JSON.stringify({
  id: "evt_123",                       // chave de idempotência
  tipo: "pagamento.confirmado",
  dados: { pedido: "PED-1001", valorCentavos: 4990, metodo: "pix" },
});
const timestamp = Math.floor(Date.now() / 1000);
const signature = "sha256=" + createHmac("sha256", secret).update(\`\${timestamp}.\${body}\`).digest("hex");

await fetch("/api/webhooks/pagamentos", {
  method: "POST",
  headers: { "content-type": "application/json", "x-timestamp": String(timestamp), "x-assinatura": signature },
  body,
});`;

const responses = [
  ["202", "Evento gravado e enfileirado."],
  ["200", "Entrega repetida: a chave já existe e nada é duplicado."],
  ["400", "JSON inválido ou sem id, tipo e dados."],
  ["401", "Assinatura ausente, inválida ou com mais de 5 minutos."],
  ["404", "Origem não cadastrada."],
  ["413", "Corpo acima de 10 KB."],
  ["429", "Limite de 20 eventos por minuto da demonstração."],
];

const endpoints = [
  ["POST", "/api/webhooks/loja", "pedido.criado: pedido, cep, valorCentavos"],
  ["POST", "/api/webhooks/pagamentos", "pagamento.confirmado: pedido, valorCentavos, metodo (pix, cartao, boleto)"],
  ["GET", "/api/eventos?status=", "Últimos 50 eventos"],
  ["GET", "/api/eventos/{id}", "Evento, histórico e registro gerado"],
];

function List({ rows }: { rows: string[][] }) {
  return (
    <ul className="mt-3 divide-y divide-line overflow-hidden rounded-lg bg-white ring-1 ring-line">
      {rows.map((row) => (
        <li key={row.join()} className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-3 text-sm">
          {row.slice(0, -1).map((cell) => (
            <code key={cell} className="text-[13px] font-semibold">
              {cell}
            </code>
          ))}
          <span className="text-muted">{row.at(-1)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function DocsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Webhooks e API</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted">
        Cada origem assina as requisições com HMAC-SHA256 usando um segredo próprio, derivado do segredo mestre do servidor. Os segredos
        não são públicos: nesta demonstração, os eventos de teste do painel passam pelo mesmo fluxo de recebimento.
      </p>

      <h2 className="mt-8 text-lg font-semibold">Endpoints</h2>
      <List rows={endpoints} />

      <h2 className="mt-8 text-lg font-semibold">Como assinar</h2>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-ink p-4 text-[13px] leading-relaxed text-white">
        <code>{signingExample}</code>
      </pre>

      <h2 className="mt-8 text-lg font-semibold">Respostas do webhook</h2>
      <List rows={responses} />

      <h2 className="mt-8 text-lg font-semibold">Retentativas</h2>
      <p className="mt-2 max-w-2xl text-[15px] text-muted">
        Falhas temporárias são repetidas até 5 vezes, com intervalo que dobra a partir de 5 segundos. Falhas permanentes (payload
        inválido, CEP inexistente) vão direto para a fila de falhas, de onde podem ser reprocessadas.
      </p>
    </>
  );
}
