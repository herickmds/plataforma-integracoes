# Hub de Integrações

Projeto autoral de [Herick Marçal](https://herick-marcal.vercel.app): um hub que recebe webhooks assinados, processa os eventos de forma assíncrona numa fila Redis, consome uma API externa e guarda o histórico de cada evento. Pedidos e pagamentos são fictícios.

## Como funciona

```
webhook → valida assinatura → grava no PostgreSQL → enfileira no Redis → responde 202
                                                            ↓
                         processador → handler → API externa (ViaCEP) → registro no destino
                                          ↓ falhou
                       temporária: nova tentativa com backoff · permanente ou 5ª vez: fila de falhas
```

- **Assinatura HMAC-SHA256** por origem, com horário assinado (janela de 5 minutos) e comparação em tempo constante.
- **Idempotência:** a chave do evento é única por origem, no recebimento e no efeito gravado.
- **Fila com confirmação:** itens retirados e não confirmados voltam depois de 60 s; a retirada é atômica (script Lua).
- **Retentativas** com backoff exponencial e variação aleatória; reprocessamento manual das falhas.
- **Recuperação:** eventos gravados que não chegaram à fila são recolocados.
- **Logs estruturados** em JSON e linha do tempo por evento.

### Processamento em ambiente serverless

A Vercel não mantém um processo ligado o tempo todo. O processamento é acionado logo após cada recebimento (`after()`) e, enquanto houver pendências, pelo painel aberto. Retentativas agendadas rodam no próximo acionamento. Em um servidor dedicado, bastaria chamar `drain()` em um laço.

## Tecnologias

Next.js 16, TypeScript, Redis (Upstash), PostgreSQL (Neon) com Drizzle ORM, zod e Vitest.

## Rodando localmente

Requer Node.js 20.9 ou mais recente.

```bash
npm install
npm run dev
```

Sem variáveis de ambiente, usa um PostgreSQL embutido (PGlite) em `.data/` e uma fila em memória.

```bash
npm test          # regras e fluxo completo, com PostgreSQL em memória
npm run typecheck
npm run lint
```

## Variáveis de ambiente

| Variável | Uso |
| --- | --- |
| `DATABASE_URL` ou `POSTGRES_URL` | PostgreSQL |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Redis (integração Upstash da Vercel) |
| `WEBHOOK_SECRET` | Segredo mestre das assinaturas (32+ caracteres) |
| `CRON_SECRET` | Protege `/api/cron/reset`, que restaura a demonstração todo dia |

## Estrutura

```
src/domain/       retentativas, assinatura e contratos de cada origem
src/application/  recebimento, processamento, handlers e demonstração
src/lib/          fila (Redis e memória), ViaCEP e logs
src/app/          painel e rotas da API
drizzle/          migrações SQL versionadas
```
