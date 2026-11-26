import type { QueryInterface } from 'sequelize';

/** @type {import('sequelize-cli').Migration} */
const migration = {
  async up(queryInterface: QueryInterface, Sequelize: typeof import('sequelize')) {
    await queryInterface.addColumn('product', 'type_id', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: {
        model: 'type',
        key: 'id',
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
  },

  async down(queryInterface: QueryInterface, _Sequelize: typeof import('sequelize')) {
    await queryInterface.removeColumn('product', 'type_id');
  },
};

export = migration;
