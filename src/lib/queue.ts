import { Redis } from "@upstash/redis";

/** Tempo para o processador confirmar um item antes de ele voltar para a fila. */
export const VISIBILITY_MS = 60_000;

/**
 * Fila com atraso e confirmação:
 * - prontos: ordem de chegada
 * - agendados: retentativas, ordenadas pelo horário em que podem rodar
 * - em andamento: itens retirados e ainda não confirmados
 */
export interface Queue {
  enqueue(id: string, delayMs?: number, now?: number): Promise<void>;
  claim(now?: number): Promise<string | null>;
  ack(id: string): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryQueue implements Queue {
  private ready: string[] = [];
  private delayed = new Map<string, number>();
  private processing = new Map<string, number>();

  async enqueue(id: string, delayMs = 0, now = Date.now()) {
    if (delayMs > 0) this.delayed.set(id, now + delayMs);
    else this.ready.push(id);
  }

  async claim(now = Date.now()) {
    for (const [set, due] of [
      [this.delayed, now],
      [this.processing, now],
    ] as const) {
      for (const [id, at] of set) {
        if (at <= due) {
          set.delete(id);
          this.ready.push(id);
        }
      }
    }
    const id = this.ready.shift() ?? null;
    if (id) this.processing.set(id, now + VISIBILITY_MS);
    return id;
  }

  async ack(id: string) {
    this.processing.delete(id);
  }

  async clear() {
    this.ready = [];
    this.delayed.clear();
    this.processing.clear();
  }
}

const KEYS = ["fila:prontos", "fila:agendados", "fila:andamento"];

// Script Lua: promove itens vencidos e retira o próximo de forma atômica.
const CLAIM_SCRIPT = `
for _, set in ipairs({KEYS[2], KEYS[3]}) do
  local due = redis.call('ZRANGEBYSCORE', set, '-inf', ARGV[1], 'LIMIT', 0, 50)
  for _, id in ipairs(due) do
    redis.call('ZREM', set, id)
    redis.call('RPUSH', KEYS[1], id)
  end
end
local id = redis.call('LPOP', KEYS[1])
if id then redis.call('ZADD', KEYS[3], ARGV[2], id) end
return id
`;

export class RedisQueue implements Queue {
  constructor(private redis: Redis) {}

  async enqueue(id: string, delayMs = 0, now = Date.now()) {
    if (delayMs > 0) await this.redis.zadd(KEYS[1], { score: now + delayMs, member: id });
    else await this.redis.rpush(KEYS[0], id);
  }

  async claim(now = Date.now()) {
    const id = await this.redis.eval(CLAIM_SCRIPT, KEYS, [String(now), String(now + VISIBILITY_MS)]);
    return id == null ? null : String(id);
  }

  async ack(id: string) {
    await this.redis.zrem(KEYS[2], id);
  }

  async clear() {
    await this.redis.del(...KEYS);
  }
}

/** Credenciais REST do Redis: a integração Upstash da Vercel publica KV_REST_API_*. */
export function redisFromEnv(): Redis | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;
}

const globalCache = globalThis as unknown as { __fila?: Queue };

export function getQueue(): Queue {
  if (!globalCache.__fila) {
    const redis = redisFromEnv();
    if (!redis && process.env.VERCEL) throw new Error("Redis não configurado (KV_REST_API_URL e KV_REST_API_TOKEN).");
    globalCache.__fila = redis ? new RedisQueue(redis) : new MemoryQueue();
  }
  return globalCache.__fila;
}
