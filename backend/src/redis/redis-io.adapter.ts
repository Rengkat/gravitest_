import { INestApplicationContext, Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';
import type Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';

/**
 * Socket.IO adapter backed by Redis pub/sub, so rooms (exam:*, leaderboard:*, whiteboard:*) and
 * server-side emits reach clients connected to ANY API instance.
 *
 * `@socket.io/redis-adapter` is loaded lazily and optionally: if it isn't installed the app still
 * boots with the default in-memory adapter (fine for one instance) and logs how to enable it.
 */
export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger('RedisIoAdapter');
  private adapterCtor: unknown = null;

  constructor(private readonly appCtx: INestApplicationContext) {
    super(appCtx);
  }

  connectToRedis(): void {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('@socket.io/redis-adapter') as { createAdapter: (p: Redis, s: Redis) => unknown };
      const client = this.appCtx.get<Redis>(REDIS_CLIENT);
      const pub = client.duplicate();
      const sub = client.duplicate();
      // The main client already logs connection trouble; avoid unhandled 'error' events here.
      pub.on('error', () => undefined);
      sub.on('error', () => undefined);
      this.adapterCtor = mod.createAdapter(pub, sub);
      this.logger.log('Socket.IO Redis adapter enabled (multi-instance realtime).');
    } catch (err) {
      this.logger.warn(
        `Socket.IO is using the in-memory adapter (${(err as Error).message.split('\n')[0]}). ` +
          'Run `npm i @socket.io/redis-adapter` for multi-instance realtime.',
      );
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  createIOServer(port: number, options?: ServerOptions): any {
    const server = super.createIOServer(port, options);
    if (this.adapterCtor) server.adapter(this.adapterCtor);
    return server;
  }
}
