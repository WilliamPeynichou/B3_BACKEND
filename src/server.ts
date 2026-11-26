import { buildContainer } from './container';

const { app, env, logger, sequelize, refreshTokens } = buildContainer();

async function main(): Promise<void> {
  await sequelize.authenticate();
  const purge = (): Promise<unknown> => refreshTokens.deleteExpired(new Date()).catch(error => logger.warn({ err: error }, 'Purge refresh tokens en échec'));
  await purge();
  const timer = setInterval(purge, 6 * 3_600_000);
  timer.unref();

  const server = app.listen(env.PORT, () => logger.info({ port: env.PORT }, 'Serveur démarré'));
  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'Arrêt');
    server.close(() => void sequelize.close().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch(error => {
  logger.error({ err: error }, 'Démarrage impossible');
  process.exit(1);
});
