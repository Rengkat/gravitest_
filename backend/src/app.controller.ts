import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';
import { CacheService } from './redis/cache.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly dataSource: DataSource,
    private readonly cache: CacheService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  // Liveness/readiness for load balancers. Redis being down only degrades (everything fails open
  // to Postgres), so it never fails the check; the database being down does.
  @Public()
  @SkipThrottle()
  @Get('health')
  async health() {
    const [db, redis] = await Promise.all([
      this.dataSource.query('SELECT 1').then(() => 'up' as const, () => 'down' as const),
      this.cache.ping(),
    ]);
    const body = { status: db === 'up' ? (redis === 'up' ? 'ok' : 'degraded') : 'down', db, redis };
    if (db === 'down') throw new ServiceUnavailableException(body);
    return body;
  }
}
