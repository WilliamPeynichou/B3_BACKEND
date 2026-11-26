import type { QueryInterface } from 'sequelize';

/** @type {import('sequelize-cli').Migration} */
const migration = {
  async up(queryInterface: QueryInterface, Sequelize: typeof import('sequelize')) {
    await queryInterface.addColumn('product', 'user_id', {
      type: Sequelize.INTEGER,
      allowNull: true, // Initially nullable to avoid errors with existing data
      references: {
        model: 'users', // name of Target model
        key: 'id', // key in Target model
      },
      onUpdate: 'CASCADE',
      onDelete: 'SET NULL',
    });
  },

  async down(queryInterface: QueryInterface, _Sequelize: typeof import('sequelize')) {
    await queryInterface.removeColumn('product', 'user_id');
  }
};

export = migration;
