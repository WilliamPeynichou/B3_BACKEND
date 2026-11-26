import type { QueryInterface } from 'sequelize';

const migration = {
  async up(queryInterface: QueryInterface, Sequelize: typeof import('sequelize')) {
    await queryInterface.createTable('password_resets', {
      id: { type: Sequelize.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false },
      user_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE',
      },
      // Seul le hash SHA-256 du jeton est stocké : une fuite de la base ne permet pas de réinitialiser un mot de passe.
      token_hash: { type: Sequelize.CHAR(64), allowNull: false, unique: true },
      expires_at: { type: Sequelize.DATE, allowNull: false },
      used_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });
    await queryInterface.addIndex('password_resets', ['user_id'], { name: 'password_resets_user_idx' });
  },

  async down(queryInterface: QueryInterface) {
    await queryInterface.dropTable('password_resets');
  },
};

export = migration;
