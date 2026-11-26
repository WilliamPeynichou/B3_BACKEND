import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import bcrypt from 'bcrypt';
import mysql from 'mysql2/promise';
import { loadEnv } from '../../src/core/config/env';
import { createSequelize } from '../../src/core/infrastructure/database';
import { buildContainer } from '../../src/container';

export interface Harness {
  base: string;
  env: ReturnType<typeof loadEnv>;
  admin: { email: string; password: string };
  events: Array<{ name: string; payload: unknown }>;
  request(method: string, url: string, options?: { body?: unknown; token?: string; form?: FormData }): Promise<{ status: number; body: any }>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

export async function startHarness(overrides: Record<string, string> = {}): Promise<Harness> {
  const base = loadEnv();
  const dbName = `app_e2e_${randomBytes(5).toString('hex')}`;
  const admin = await mysql.createConnection({ host: base.DB_HOST, port: base.DB_PORT, user: base.DB_USER, password: base.DB_PASS });
  await admin.query('CREATE DATABASE ??', [dbName]);

  const env = loadEnv({ ...process.env, NODE_ENV: 'test', DB_NAME: dbName, LOG_LEVEL: 'silent', REFRESH_TOKEN_TTL_DAYS: '5', RATE_LIMIT_AUTH_MAX: '10000', ...overrides });
  const uploadDir = path.join(os.tmpdir(), dbName);
  Object.assign(process.env, { NODE_ENV: 'test', DB_NAME: dbName, UPLOAD_DIR: uploadDir, ADMIN_EMAIL: 'root@example.com', ADMIN_PASSWORD: 'RootPassword1' });
  execFileSync('npx', ['tsc'], { stdio: 'pipe' });
  execFileSync('npx', ['sequelize', 'db:migrate'], { env: process.env, stdio: 'pipe' });
  execFileSync('npx', ['sequelize', 'db:seed:all'], { env: process.env, stdio: 'pipe' });

  const sequelize = createSequelize(env);
  const container = buildContainer({ ...env, UPLOAD_DIR: uploadDir }, sequelize);
  const seen: Array<{ name: string; payload: unknown }> = [];
  for (const name of ['user.registered', 'user.logged_in', 'user.logged_out', 'user.password_reset_requested', 'user.password_reset', 'user.refresh_reuse_detected', 'user.permissions_changed', 'product.created', 'product.updated', 'product.deleted'] as const) {
    container.bus.subscribe(name, payload => { seen.push({ name, payload }); });
  }
  const server: Server = await new Promise(resolve => { const s = container.app.listen(0, '127.0.0.1', () => resolve(s)); });
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;

  return {
    base: url,
    env,
    admin: { email: 'root@example.com', password: 'RootPassword1' },
    events: seen,
    async request(method, route, options = {}) {
      const headers: Record<string, string> = {};
      if (options.token) headers.authorization = `Bearer ${options.token}`;
      if (options.body !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(`${url}${route}`, { method, headers, body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined) });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null };
    },
    async query<T>(sql: string, params: unknown[] = []) {
      const [rows] = await sequelize.query(sql, { replacements: params });
      return rows as T[];
    },
    async close() {
      await new Promise(resolve => server.close(resolve));
      await sequelize.close();
      await admin.query('DROP DATABASE IF EXISTS ??', [dbName]);
      await admin.end();
      rmSync(uploadDir, { recursive: true, force: true });
    },
  };
}

export const hashForTest = (plain: string): Promise<string> => bcrypt.hash(plain, 4);
