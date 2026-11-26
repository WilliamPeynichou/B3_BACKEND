import type { QueryInterface } from 'sequelize';

const USER_MASK = 3;
const ADMIN_MASK = 31;

const migration = {
  async up(queryInterface: QueryInterface, Sequelize: typeof import('sequelize')) {
    await queryInterface.addColumn('users', 'failed_login_attempts', { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 });
    await queryInterface.addColumn('users', 'locked_until', { type: Sequelize.DATE, allowNull: true });
    await queryInterface.sequelize.query(`UPDATE users SET permissions = ${ADMIN_MASK} WHERE role = 'admin'`);
    await queryInterface.sequelize.query(`UPDATE users SET permissions = ${USER_MASK} WHERE role <> 'admin'`);
    await queryInterface.removeColumn('users', 'role');
  },

  async down(queryInterface: QueryInterface, Sequelize: typeof import('sequelize')) {
    await queryInterface.addColumn('users', 'role', { type: Sequelize.ENUM('admin', 'user'), allowNull: false, defaultValue: 'user' });
    await queryInterface.sequelize.query(`UPDATE users SET role = 'admin' WHERE (permissions & ${ADMIN_MASK}) = ${ADMIN_MASK}`);
    await queryInterface.sequelize.query("UPDATE users SET permissions = 15 WHERE role = 'admin'");
    await queryInterface.sequelize.query("UPDATE users SET permissions = 3 WHERE role <> 'admin'");
    await queryInterface.removeColumn('users', 'locked_until');
    await queryInterface.removeColumn('users', 'failed_login_attempts');
  },
};

export = migration;
