import { buildApp } from './app';
import { env } from './config/env';
import { db, checkDatabaseConnection } from './config/database';
import { redis, redisSub, checkRedisConnection } from './config/redis';
import { runMigrations } from './config/migrate';
import { eventBus } from './gateway/event.bus';
import { initSocketGateway } from './gateway/socket.gateway';

async function start() {
  const app = buildApp();
  initSocketGateway(app.server, eventBus);

  try {
    await checkDatabaseConnection();
    app.log.info('PostgreSQL connected');

    await runMigrations(db);
    app.log.info('Migrations applied');

    await checkRedisConnection();
    app.log.info('Redis connected');

    await app.listen({ port: env.PORT, host: env.HOST });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }

  const shutdown = async (signal: string) => {
    app.log.info(`${signal} received, shutting down`);
    await app.close();
    await db.end();
    redis.disconnect();
    redisSub.disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
