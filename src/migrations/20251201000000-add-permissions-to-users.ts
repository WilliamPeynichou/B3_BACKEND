import type { QueryInterface } from 'sequelize';

// Masque 64 bits des permissions. Valeurs figées ici : 3 = créer + modifier ses produits, 15 = tous les droits actuels.
const migration = {
  async up(queryInterface: QueryInterface, Sequelize: typeof import('sequelize')) {
    await queryInterface.addColumn('users', 'permissions', {
      type: Sequelize.BIGINT.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
    });
    await queryInterface.sequelize.query("UPDATE users SET permissions = 15 WHERE role = 'admin'");
    await queryInterface.sequelize.query("UPDATE users SET permissions = 3 WHERE role = 'user'");
  },

  async down(queryInterface: QueryInterface, _Sequelize: typeof import('sequelize')) {
    await queryInterface.removeColumn('users', 'permissions');
  },
};

export = migration;
