import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { ConflictError } from '../../src/core/domain/errors';
import type { Clock, EventPublisher, PasswordHasher } from '../../src/core/ports/ports';
import type { DomainEvents, EventName } from '../../src/core/events/domain-events';
import type { NewUser, PasswordResetRecord, RefreshTokenRecord, User } from '../../src/contexts/identity/domain/entities';
import type { CryptoService, PasswordResetRepository, RefreshClaims, RefreshTokenRepository, TokenService, UserRepository } from '../../src/contexts/identity/application/ports';
import type { Principal } from '../../src/core/permissions/access';
import type { Page } from '../../src/core/domain/page';

export class FakeClock implements Clock {
  constructor(public current = new Date('2025-01-01T00:00:00Z')) {}
  now(): Date { return new Date(this.current); }
  advance(minutes: number): void { this.current = new Date(this.current.getTime() + minutes * 60_000); }
}

export class RecordingEvents implements EventPublisher {
  readonly published: Array<{ name: EventName; payload: unknown }> = [];
  async publish<K extends EventName>(name: K, payload: DomainEvents[K]): Promise<void> { this.published.push({ name, payload }); }
  names(): EventName[] { return this.published.map(event => event.name); }
}

export const fakeHasher: PasswordHasher = {
  hash: async plain => `hash:${plain}`,
  verify: async (plain, hash) => hash === `hash:${plain}`,
};

export const fakeCrypto: CryptoService = {
  uuid: () => randomUUID(),
  randomToken: () => randomBytes(8).toString('hex'),
  sha256: value => createHash('sha256').update(value).digest('hex'),
};

export class FakeUsers implements UserRepository {
  readonly rows: User[] = [];
  private nextId = 1;

  add(partial: Partial<User> & Pick<User, 'email' | 'permissions'>): User {
    const user: User = { id: this.nextId++, firstname: 'A', lastname: 'B', passwordHash: 'hash:Password1', failedLoginAttempts: 0, lockedUntil: null, createdAt: new Date(0), ...partial };
    this.rows.push(user);
    return user;
  }
  async findByEmail(email: string) { return this.rows.find(user => user.email === email) ?? null; }
  async findById(id: number) { return this.rows.find(user => user.id === id) ?? null; }
  async create(input: NewUser) {
    if (await this.findByEmail(input.email)) throw new ConflictError('Cet email est déjà utilisé');
    return this.add(input);
  }
  async updatePermissions(id: number, permissions: bigint) {
    const user = await this.findById(id);
    if (user) user.permissions = permissions;
    return user;
  }
  async updatePassword(id: number, passwordHash: string) { const user = await this.findById(id); if (user) user.passwordHash = passwordHash; }
  async recordFailedLogin(id: number, attempts: number, lockedUntil: Date | null) { const user = await this.findById(id); if (user) Object.assign(user, { failedLoginAttempts: attempts, lockedUntil }); }
  async clearFailedLogins(id: number) { await this.recordFailedLogin(id, 0, null); }
  async list(): Promise<Page<User>> { return { items: [...this.rows], total: this.rows.length }; }
}

export class FakeRefreshTokens implements RefreshTokenRepository {
  readonly rows = new Map<string, RefreshTokenRecord>();
  async create(record: RefreshTokenRecord) { this.rows.set(record.jti, { ...record }); }
  async findByJti(jti: string) { return this.rows.get(jti) ?? null; }
  async markUsed(jti: string, now: Date) {
    const row = this.rows.get(jti);
    if (!row || row.usedAt || row.revokedAt) return false;
    row.usedAt = now;
    return true;
  }
  async revokeFamily(familyId: string, now: Date) { for (const row of this.rows.values()) if (row.familyId === familyId && !row.revokedAt) row.revokedAt = now; }
  async revokeAllForUser(userId: number, now: Date) { for (const row of this.rows.values()) if (row.userId === userId && !row.revokedAt) row.revokedAt = now; }
  async deleteExpired(now: Date) { let count = 0; for (const [jti, row] of this.rows) if (row.expiresAt < now) { this.rows.delete(jti); count++; } return count; }
}

export class FakeResets implements PasswordResetRepository {
  readonly rows: PasswordResetRecord[] = [];
  private nextId = 1;
  async replaceForUser(userId: number, tokenHash: string, expiresAt: Date) {
    for (let i = this.rows.length - 1; i >= 0; i--) if (this.rows[i]!.userId === userId && !this.rows[i]!.usedAt) this.rows.splice(i, 1);
    this.rows.push({ id: this.nextId++, userId, tokenHash, expiresAt, usedAt: null });
  }
  async findByTokenHash(tokenHash: string) { return this.rows.find(row => row.tokenHash === tokenHash) ?? null; }
  async markUsed(id: number, now: Date) {
    const row = this.rows.find(item => item.id === id);
    if (!row || row.usedAt) return false;
    row.usedAt = now;
    return true;
  }
}

export class FakeTokens implements TokenService {
  signAccess(user: Pick<User, 'id' | 'permissions'>) { return `access.${user.id}.${user.permissions}`; }
  signRefresh(claims: RefreshClaims & { expiresAt: Date }) { return `refresh.${claims.userId}.${claims.jti}.${claims.familyId}`; }
  verifyAccess(token: string): Principal {
    const [kind, id, mask] = token.split('.');
    if (kind !== 'access') throw new Error('invalid');
    return { userId: Number(id), permissions: BigInt(mask!) };
  }
  verifyRefresh(token: string): RefreshClaims {
    const [kind, id, jti, familyId] = token.split('.');
    if (kind !== 'refresh' || !jti || !familyId) throw new Error('invalid');
    return { userId: Number(id), jti, familyId };
  }
}
