import { Sequelize } from 'sequelize';
import type { Env } from '../config/env';

export function createSequelize(env: Env, logging: false | ((sql: string) => void) = false): Sequelize {
  return new Sequelize(env.DB_NAME, env.DB_USER, env.DB_PASS, {
    host: env.DB_HOST,
    port: env.DB_PORT,
    dialect: 'mysql',
    logging,
    // BIGINT en chaîne : un masque de permissions 64 bits ne tient pas dans un number JavaScript.
    dialectOptions: { decimalNumbers: true, supportBigNumbers: true, bigNumberStrings: true },
    define: { underscored: true },
    pool: { max: 10, min: 0, idle: 10_000 },
  });
}

/** LIKE : `%` et `_` saisis par l'utilisateur doivent être littéraux. */
export const escapeLike = (value: string): string => value.replace(/[\\%_]/g, char => `\\${char}`);
