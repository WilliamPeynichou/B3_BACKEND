import 'dotenv/config';

// Configuration lue par sequelize-cli (db:migrate, db:seed). L'application, elle, passe par core/config/env.ts.
const shared = {
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 3306),
  dialect: 'mysql',
  dialectOptions: { decimalNumbers: true, supportBigNumbers: true, bigNumberStrings: true },
  define: { underscored: true },
} as const;

export = { development: shared, test: shared, production: shared };
