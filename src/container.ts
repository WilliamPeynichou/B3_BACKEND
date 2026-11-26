import path from 'node:path';
import type { Sequelize } from 'sequelize';
import { loadEnv, type Env } from './core/config/env';
import { createBcryptHasher, createLogMailer, createSmtpMailer, systemClock } from './core/infrastructure/adapters';
import { createSequelize } from './core/infrastructure/database';
import { InMemoryEventBus } from './core/infrastructure/in-memory-event-bus';
import { createLogger } from './core/infrastructure/logger';
import { createApp } from './app';
import { CreateProduct, DeleteProduct, GetProduct, ListProducts, UpdateProduct } from './contexts/catalog/application/use-cases';
import { SequelizeProductRepository, initCatalogModels } from './contexts/catalog/infrastructure/product-repository';
import { createImageRemover, registerCatalogSubscribers } from './contexts/catalog/infrastructure/subscribers';
import { LoginUser } from './contexts/identity/application/login-user';
import { LogoutUser } from './contexts/identity/application/logout-user';
import { RequestPasswordReset, ResetPassword } from './contexts/identity/application/password-reset';
import { GetCurrentUser, ListUsers } from './contexts/identity/application/read-users';
import { RefreshSession } from './contexts/identity/application/refresh-session';
import { RegisterUser } from './contexts/identity/application/register-user';
import { SessionIssuer } from './contexts/identity/application/session-issuer';
import { SetUserPermissions } from './contexts/identity/application/set-user-permissions';
import { JwtTokenService, nodeCrypto } from './contexts/identity/infrastructure/jwt-token-service';
import { initIdentityModels } from './contexts/identity/infrastructure/models';
import { SequelizePasswordResetRepository, SequelizeRefreshTokenRepository, SequelizeUserRepository } from './contexts/identity/infrastructure/repositories';
import { registerIdentitySubscribers } from './contexts/identity/infrastructure/subscribers';

export function buildContainer(env: Env = loadEnv(), sequelize: Sequelize = createSequelize(env)) {
  const logger = createLogger(env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'), env.NODE_ENV === 'development');
  const bus = new InMemoryEventBus(logger);
  const hasher = createBcryptHasher(env.BCRYPT_ROUNDS);
  const mailer = env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASSWORD && env.SMTP_FROM
    ? createSmtpMailer({ host: env.SMTP_HOST, port: env.SMTP_PORT, user: env.SMTP_USER, password: env.SMTP_PASSWORD, from: env.SMTP_FROM })
    : createLogMailer(logger);

  initIdentityModels(sequelize);
  initCatalogModels(sequelize);

  const users = new SequelizeUserRepository();
  const refreshTokens = new SequelizeRefreshTokenRepository();
  const resets = new SequelizePasswordResetRepository();
  const products = new SequelizeProductRepository();

  const accessTtlSeconds = env.ACCESS_TOKEN_TTL_MINUTES * 60;
  const tokens = new JwtTokenService({ accessSecret: env.JWT_SECRET, refreshSecret: env.JWT_REFRESH_SECRET ?? `${env.JWT_SECRET}:refresh`, accessTtlSeconds });
  const sessions = new SessionIssuer(tokens, refreshTokens, nodeCrypto, systemClock, { refreshTtlDays: env.REFRESH_TOKEN_TTL_DAYS, accessTtlSeconds });

  const uploadDir = path.resolve(env.UPLOAD_DIR);
  registerIdentitySubscribers(bus, { mailer, logger, appUrl: env.APP_URL });
  registerCatalogSubscribers(bus, { removeImage: createImageRemover(uploadDir, logger), logger });

  const identity = {
    register: new RegisterUser(users, hasher, sessions, bus),
    login: new LoginUser(users, hasher, sessions, bus, systemClock),
    refresh: new RefreshSession(users, refreshTokens, tokens, sessions, bus, systemClock),
    logout: new LogoutUser(refreshTokens, tokens, bus, systemClock),
    me: new GetCurrentUser(users),
    listUsers: new ListUsers(users),
    setPermissions: new SetUserPermissions(users, bus),
    requestPasswordReset: new RequestPasswordReset(users, resets, nodeCrypto, bus, systemClock),
    resetPassword: new ResetPassword(users, resets, refreshTokens, hasher, nodeCrypto, bus, systemClock),
  };
  const catalog = {
    create: new CreateProduct(products, bus),
    update: new UpdateProduct(products, bus),
    remove: new DeleteProduct(products, bus),
    get: new GetProduct(products),
    list: new ListProducts(products),
  };

  const app = createApp({ env, logger, sequelize, tokens, identity, catalog, uploadDir });
  return { app, env, logger, sequelize, refreshTokens, bus };
}
