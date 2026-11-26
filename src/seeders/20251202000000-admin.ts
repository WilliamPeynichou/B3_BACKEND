import bcrypt from 'bcrypt';
import type { QueryInterface } from 'sequelize';

const ADMIN_MASK = 31;

const seeder = {
  async up(queryInterface: QueryInterface) {
    const email = process.env.ADMIN_EMAIL ?? 'admin@example.com';
    const password = process.env.ADMIN_PASSWORD;
    if (!password) throw new Error('ADMIN_PASSWORD requis pour créer le compte admin');
    const passwordHash = await bcrypt.hash(password, 10);
    const now = new Date();
    await queryInterface.sequelize.query(
      `INSERT INTO users (firstname, lastname, email, password, permissions, created_at, updated_at)
       VALUES ('Admin', 'Root', :email, :passwordHash, :mask, :now, :now)
       ON DUPLICATE KEY UPDATE permissions = :mask`,
      { replacements: { email, passwordHash, mask: ADMIN_MASK, now } },
    );
  },

  async down(queryInterface: QueryInterface) {
    await queryInterface.bulkDelete('users', { email: process.env.ADMIN_EMAIL ?? 'admin@example.com' });
  },
};

export = seeder;
