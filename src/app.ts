import path from 'node:path';
import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { Router, type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import type { Sequelize } from 'sequelize';
import type { Env } from './core/config/env';
import { createAuthenticate } from './core/http/auth';
import { createErrorHandler, notFoundHandler } from './core/http/error-handler';
import { openApiSpec } from './core/http/openapi';
import type { Logger } from './core/ports/ports';
import { createImageUpload } from './contexts/catalog/presentation/upload';
import { createProductsRouter, type CatalogUseCases } from './contexts/catalog/presentation/routes';
import { createAuthRouter, createUsersRouter, type IdentityUseCases } from './contexts/identity/presentation/routes';
import type { JwtTokenService } from './contexts/identity/infrastructure/jwt-token-service';

export interface AppDeps {
  env: Env;
  logger: Logger & { pino: import('pino').Logger };
  sequelize: Sequelize;
  tokens: JwtTokenService;
  identity: IdentityUseCases;
  catalog: CatalogUseCases;
  uploadDir: string;
}

export function createApp({ env, logger, sequelize, tokens, identity, catalog, uploadDir }: AppDeps): Express {
  const app = express();
  const isProd = env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.CORS_ORIGIN ?? '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'Authorization'] }));
  app.use(pinoHttp({ logger: logger.pino, genReqId: req => req.headers['x-request-id']?.toString() ?? randomUUID(), autoLogging: env.NODE_ENV !== 'test' }));
  app.use(express.json({ limit: '100kb' }));

  app.use(express.static(path.join(__dirname, '../public')));
  app.use('/images', express.static(path.resolve(uploadDir), { index: false }));

  const authenticate = createAuthenticate(tokens);
  const authLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: env.RATE_LIMIT_AUTH_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ success: false, error: { code: 'RATE_LIMITED', message: 'Trop de requêtes, réessayez plus tard', requestId: String(req.id ?? '') } });
    },
  });

  const api = Router();
  api.get('/health', async (_req, res) => {
    try {
      await sequelize.authenticate();
      res.json({ success: true, data: { status: 'ok', uptime: Math.round(process.uptime()) } });
    } catch {
      res.status(503).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Base de données indisponible' } });
    }
  });
  if (!isProd) api.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  api.use('/auth', createAuthRouter(identity, authenticate, authLimiter));
  api.use('/users', createUsersRouter(identity, authenticate));
  api.use('/products', createProductsRouter(catalog, authenticate, createImageUpload(uploadDir)));
  api.use(notFoundHandler);

  app.use('/api', api);
  app.use(createErrorHandler(logger));
  return app;
}
