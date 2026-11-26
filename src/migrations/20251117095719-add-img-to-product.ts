import type { QueryInterface } from 'sequelize';

/** @type {import('sequelize-cli').Migration} */
const migration = {
  async up(queryInterface: QueryInterface, Sequelize: typeof import('sequelize')) {
    await queryInterface.addColumn('product', 'img', {
      type: Sequelize.STRING,
      allowNull: true,
    });
  },

  async down(queryInterface: QueryInterface, _Sequelize: typeof import('sequelize')) {
    await queryInterface.removeColumn('product', 'img');
  },
};

export = migration;
