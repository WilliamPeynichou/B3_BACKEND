import { Op, UniqueConstraintError } from 'sequelize';
import { ConflictError } from '../../../core/domain/errors';
import type { Page } from '../../../core/domain/page';
import { escapeLike } from '../../../core/infrastructure/database';
import { parseMask } from '../../../core/permissions/permissions';
import type { NewUser, PasswordResetRecord, RefreshTokenRecord, User } from '../domain/entities';
import type { ListUsersQuery, PasswordResetRepository, RefreshTokenRepository, UserRepository } from '../application/ports';
import { PasswordResetModel, RefreshTokenModel, UserModel } from './models';

const toUser = (row: UserModel): User => ({
  id: row.id,
  email: row.email,
  firstname: row.firstname,
  lastname: row.lastname,
  passwordHash: row.passwordHash,
  permissions: parseMask(row.permissions),
  failedLoginAttempts: row.failedLoginAttempts,
  lockedUntil: row.lockedUntil,
  createdAt: row.createdAt,
});

export class SequelizeUserRepository implements UserRepository {
  async findByEmail(email: string): Promise<User | null> {
    const row = await UserModel.findOne({ where: { email } });
    return row && toUser(row);
  }

  async findById(id: number): Promise<User | null> {
    const row = await UserModel.findByPk(id);
    return row && toUser(row);
  }

  async create(user: NewUser): Promise<User> {
    try {
      return toUser(await UserModel.create({ ...user, permissions: user.permissions.toString() }));
    } catch (error) {
      if (error instanceof UniqueConstraintError) throw new ConflictError('Cet email est déjà utilisé');
      throw error;
    }
  }

  async updatePermissions(id: number, permissions: bigint): Promise<User | null> {
    const row = await UserModel.findByPk(id);
    if (!row) return null;
    await row.update({ permissions: permissions.toString() });
    return toUser(row);
  }

  async updatePassword(id: number, passwordHash: string): Promise<void> {
    await UserModel.update({ passwordHash }, { where: { id } });
  }

  async recordFailedLogin(id: number, attempts: number, lockedUntil: Date | null): Promise<void> {
    await UserModel.update({ failedLoginAttempts: attempts, lockedUntil }, { where: { id } });
  }

  async clearFailedLogins(id: number): Promise<void> {
    await UserModel.update({ failedLoginAttempts: 0, lockedUntil: null }, { where: { id } });
  }

  async list({ page, limit, search }: ListUsersQuery): Promise<Page<User>> {
    const pattern = search ? `%${escapeLike(search)}%` : null;
    const where = pattern
      ? { [Op.or]: [{ email: { [Op.like]: pattern } }, { firstname: { [Op.like]: pattern } }, { lastname: { [Op.like]: pattern } }] }
      : {};
    const { rows, count } = await UserModel.findAndCountAll({ where, order: [['id', 'ASC']], limit, offset: (page - 1) * limit });
    return { items: rows.map(toUser), total: count };
  }
}

const toRefresh = (row: RefreshTokenModel): RefreshTokenRecord => ({
  jti: row.jti,
  userId: row.userId,
  familyId: row.familyId,
  expiresAt: row.expiresAt,
  usedAt: row.usedAt,
  revokedAt: row.revokedAt,
});

export class SequelizeRefreshTokenRepository implements RefreshTokenRepository {
  async create(record: RefreshTokenRecord): Promise<void> {
    await RefreshTokenModel.create(record);
  }

  async findByJti(jti: string): Promise<RefreshTokenRecord | null> {
    const row = await RefreshTokenModel.findByPk(jti);
    return row && toRefresh(row);
  }

  async markUsed(jti: string, now: Date): Promise<boolean> {
    // Un seul UPDATE conditionnel : sous concurrence, exactement un appelant obtient 1 ligne modifiée.
    const [count] = await RefreshTokenModel.update({ usedAt: now }, { where: { jti, usedAt: null, revokedAt: null } });
    return count === 1;
  }

  async revokeFamily(familyId: string, now: Date): Promise<void> {
    await RefreshTokenModel.update({ revokedAt: now }, { where: { familyId, revokedAt: null } });
  }

  async revokeAllForUser(userId: number, now: Date): Promise<void> {
    await RefreshTokenModel.update({ revokedAt: now }, { where: { userId, revokedAt: null } });
  }

  deleteExpired(now: Date): Promise<number> {
    return RefreshTokenModel.destroy({ where: { expiresAt: { [Op.lt]: now } } });
  }
}

const toReset = (row: PasswordResetModel): PasswordResetRecord => ({
  id: row.id,
  userId: row.userId,
  tokenHash: row.tokenHash,
  expiresAt: row.expiresAt,
  usedAt: row.usedAt,
});

export class SequelizePasswordResetRepository implements PasswordResetRepository {
  async replaceForUser(userId: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await PasswordResetModel.destroy({ where: { userId, usedAt: null } });
    await PasswordResetModel.create({ userId, tokenHash, expiresAt, usedAt: null });
  }

  async findByTokenHash(tokenHash: string): Promise<PasswordResetRecord | null> {
    const row = await PasswordResetModel.findOne({ where: { tokenHash } });
    return row && toReset(row);
  }

  async markUsed(id: number, now: Date): Promise<boolean> {
    const [count] = await PasswordResetModel.update({ usedAt: now }, { where: { id, usedAt: null } });
    return count === 1;
  }
}
