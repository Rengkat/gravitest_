import { Logger } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type Redis from 'ioredis';

/** Same shape @nestjs/throttler v6 expects back from `increment` (times in SECONDS). */
export interface ThrottlerRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

// KEYS[1] hit counter, KEYS[2] block flag.
// ARGV[1] ttl ms, ARGV[2] limit, ARGV[3] block duration ms.
// Atomic so concurrent API instances can never both squeeze in under the limit.
const SCRIPT = `
local blocked = redis.call('PTTL', KEYS[2])
if blocked > 0 then
  local cur = tonumber(redis.call('GET', KEYS[1]) or '0')
  local ttl = redis.call('PTTL', KEYS[1])
  if ttl < 0 then ttl = 0 end
  return {cur, ttl, 1, blocked}
end
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
if hits > tonumber(ARGV[2]) then
  local block = tonumber(ARGV[3])
  if block > 0 then
    redis.call('SET', KEYS[2], '1', 'PX', block)
    return {hits, ttl, 1, block}
  end
  return {hits, ttl, 1, 0}
end
return {hits, ttl, 0, 0}
`;

interface LocalEntry {
  hits: number;
  expiresAt: number;
  blockedUntil: number;
}

/**
 * Rate-limit counters in Redis, so the limit is shared by every API instance instead of being
 * multiplied by the instance count. Falls back to an in-process counter when Redis is not ready
 * or errors: a Redis outage must never take the API down or lift the limit entirely.
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger('RedisThrottler');
  private readonly local = new Map<string, LocalEntry>();
  private lastWarn = 0;

  constructor(private readonly redis: Redis) {
    // Don't let the fallback map grow without bound.
    setInterval(() => this.sweep(), 60_000).unref();
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerRecord> {
    const base = `gt:throttle:${throttlerName}:${key}`;
    if (this.redis.status === 'ready') {
      try {
        const res = (await this.redis.eval(
          SCRIPT,
          2,
          base,
          `${base}:block`,
          String(ttl),
          String(limit),
          String(blockDuration),
        )) as number[];
        return {
          totalHits: Number(res[0]),
          timeToExpire: Math.ceil(Number(res[1]) / 1000),
          isBlocked: Number(res[2]) === 1,
          timeToBlockExpire: Math.ceil(Number(res[3]) / 1000),
        };
      } catch (err) {
        const now = Date.now();
        if (now - this.lastWarn > 30_000) {
          this.lastWarn = now;
          this.logger.warn(`Redis throttling failed (${(err as Error).message}); using in-process counters.`);
        }
      }
    }
    return this.incrementLocal(base, ttl, limit, blockDuration);
  }

  private incrementLocal(key: string, ttl: number, limit: number, blockDuration: number): ThrottlerRecord {
    const now = Date.now();
    let e = this.local.get(key);
    if (!e || e.expiresAt <= now) {
      e = { hits: 0, expiresAt: now + ttl, blockedUntil: 0 };
      this.local.set(key, e);
    }
    if (e.blockedUntil > now) {
      return {
        totalHits: e.hits,
        timeToExpire: Math.ceil((e.expiresAt - now) / 1000),
        isBlocked: true,
        timeToBlockExpire: Math.ceil((e.blockedUntil - now) / 1000),
      };
    }
    e.hits += 1;
    const over = e.hits > limit;
    if (over && blockDuration > 0) e.blockedUntil = now + blockDuration;
    return {
      totalHits: e.hits,
      timeToExpire: Math.ceil((e.expiresAt - now) / 1000),
      isBlocked: over,
      timeToBlockExpire: over ? Math.ceil(blockDuration / 1000) : 0,
    };
  }

  private sweep() {
    const now = Date.now();
    for (const [k, e] of this.local) if (e.expiresAt <= now && e.blockedUntil <= now) this.local.delete(k);
  }
}
