import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type Redis from 'ioredis';
import { randomUUID } from 'crypto';
import { REDIS_CLIENT } from './redis.constants';

/** Every key this app writes is namespaced so the Redis can be shared safely. */
const NS = 'gt:';

/** A cache lookup must never be the slow part of a request. */
const OP_TIMEOUT_MS = 400;

const UNLOCK_LUA = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;

type Handler = (message: string) => void;

/**
 * Thin, fail-open wrapper over the shared Redis client.
 *
 * Fail-open is deliberate: Redis is an accelerator here (caches, locks, cross-instance
 * fan-out), never the source of truth. When it is down, slow or not yet connected every
 * method degrades to "cache miss / no-op" and the request carries on against Postgres.
 * (The raw client is configured with `maxRetriesPerRequest: null` for BullMQ, which means
 * commands would otherwise queue forever during an outage — so we check readiness and
 * race every call against a short timeout.)
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  /** Identifies this process so pub/sub listeners can ignore their own messages. */
  readonly instanceId = randomUUID();

  private subscriber: Redis | null = null;
  private readonly handlers = new Map<string, Set<Handler>>();

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  get ready(): boolean {
    return this.redis.status === 'ready';
  }

  /** Round-trip to Redis for the health check: 'up' | 'down' (never throws). */
  async ping(): Promise<'up' | 'down'> {
    return (await this.guard('ping', async () => (await this.redis.ping()) === 'PONG', false)) ? 'up' : 'down';
  }

  private k(key: string): string {
    return key.startsWith(NS) ? key : NS + key;
  }

  private async guard<T>(label: string, op: () => Promise<T>, fallback: T): Promise<T> {
    if (!this.ready) return fallback;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        op(),
        new Promise<T>((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), OP_TIMEOUT_MS);
        }),
      ]);
    } catch (err) {
      this.logger.debug(`${label} skipped: ${(err as Error).message}`);
      return fallback;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // ── plain values ────────────────────────────────────────────────────────

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.guard('get', () => this.redis.get(this.k(key)), null as string | null);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const payload = JSON.stringify(value);
    await this.guard('set', () => this.redis.set(this.k(key), payload, 'EX', Math.max(1, ttlSeconds)), null);
  }

  async del(...keys: string[]): Promise<void> {
    if (!keys.length) return;
    await this.guard('del', () => this.redis.del(...keys.map((k) => this.k(k))), 0);
  }

  /** Remove every key that starts with `prefix` (SCAN + UNLINK, never KEYS). */
  async delByPrefix(prefix: string): Promise<void> {
    await this.guard(
      'delByPrefix',
      async () => {
        let cursor = '0';
        do {
          const [next, keys] = await this.redis.scan(cursor, 'MATCH', `${this.k(prefix)}*`, 'COUNT', 200);
          cursor = next;
          if (keys.length) await this.redis.unlink(...keys);
        } while (cursor !== '0');
        return true;
      },
      false,
    );
  }

  /**
   * Cache-aside helper: return the cached value, or run `loader`, cache and return it.
   * A loader error is never cached; a cache error is never surfaced.
   */
  async wrap<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
    const hit = await this.get<{ v: T }>(key);
    if (hit) return hit.v;
    const value = await loader();
    if (value !== undefined) await this.set(key, { v: value }, ttlSeconds);
    return value;
  }

  /** Fixed-window counter. Returns the new count, or null when Redis is unavailable. */
  async incr(key: string, ttlSeconds: number): Promise<number | null> {
    return this.guard<number | null>(
      'incr',
      async () => {
        const full = this.k(key);
        const n = await this.redis.incr(full);
        if (n === 1) await this.redis.expire(full, Math.max(1, ttlSeconds));
        return n;
      },
      null,
    );
  }

  // ── locks ───────────────────────────────────────────────────────────────

  /**
   * Try to take a lock. Resolves to a token to pass to `unlock`, or null when someone else
   * holds it. When Redis is down it resolves to a token anyway (fail-open): callers keep
   * their own in-process guard, this only adds cross-instance exclusion when available.
   */
  async tryLock(key: string, ttlMs: number): Promise<string | null> {
    const token = randomUUID();
    if (!this.ready) return token;
    const res = await this.guard<'OK' | null | 'ERR'>(
      'tryLock',
      () => this.redis.set(this.k(`lock:${key}`), token, 'PX', ttlMs, 'NX'),
      'ERR',
    );
    if (res === 'ERR') return token;
    return res === 'OK' ? token : null;
  }

  async unlock(key: string, token: string): Promise<void> {
    await this.guard('unlock', () => this.redis.eval(UNLOCK_LUA, 1, this.k(`lock:${key}`), token), 0);
  }

  // ── pub/sub (cross-instance fan-out) ────────────────────────────────────

  async publish(channel: string, payload: unknown): Promise<void> {
    const msg = JSON.stringify({ from: this.instanceId, payload });
    await this.guard('publish', () => this.redis.publish(this.k(channel), msg), 0);
  }

  /**
   * Listen on a channel. The handler receives the decoded payload and whether it was published
   * by this same process (so a caller that already applied the change locally can skip it).
   */
  subscribe<T>(channel: string, handler: (payload: T, fromSelf: boolean) => void): void {
    const full = this.k(channel);
    const wrapped: Handler = (raw) => {
      try {
        const { from, payload } = JSON.parse(raw) as { from: string; payload: T };
        handler(payload, from === this.instanceId);
      } catch (err) {
        this.logger.warn(`Bad message on ${full}: ${(err as Error).message}`);
      }
    };
    const set = this.handlers.get(full) ?? new Set<Handler>();
    set.add(wrapped);
    this.handlers.set(full, set);

    if (!this.subscriber) {
      // A subscribed connection can't run normal commands, so it gets its own.
      this.subscriber = this.redis.duplicate();
      this.subscriber.on('error', () => {
        /* the main client already logs connection trouble; ioredis resubscribes on reconnect */
      });
      this.subscriber.on('message', (ch: string, message: string) => {
        this.handlers.get(ch)?.forEach((h) => h(message));
      });
    }
    this.subscriber.subscribe(full).catch((err: Error) => {
      this.logger.warn(`Subscribe to ${full} failed: ${err.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.subscriber) {
      try {
        await this.subscriber.quit();
      } catch {
        this.subscriber.disconnect();
      }
    }
  }
}
