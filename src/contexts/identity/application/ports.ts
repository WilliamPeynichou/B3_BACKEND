import type { Page } from '../../../core/domain/page';
import type { Principal } from '../../../core/permissions/access';
import type { PasswordResetRecord, NewUser, RefreshTokenRecord, User } from '../domain/entities';

export interface ListUsersQuery { page: number; limit: number; search?: string }

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  findById(id: number): Promise<User | null>;
  /** Lève ConflictError si l'email existe déjà. */
  create(user: NewUser): Promise<User>;
  updatePermissions(id: number, permissions: bigint): Promise<User | null>;
  updatePassword(id: number, passwordHash: string): Promise<void>;
  recordFailedLogin(id: number, attempts: number, lockedUntil: Date | null): Promise<void>;
  clearFailedLogins(id: number): Promise<void>;
  list(query: ListUsersQuery): Promise<Page<User>>;
}

export interface RefreshTokenRepository {
  create(record: RefreshTokenRecord): Promise<void>;
  findByJti(jti: string): Promise<RefreshTokenRecord | null>;
  /** Atomique : ne réussit que si le jeton n'a jamais été utilisé ni révoqué. C'est ce qui détecte le rejeu. */
  markUsed(jti: string, now: Date): Promise<boolean>;
  revokeFamily(familyId: string, now: Date): Promise<void>;
  revokeAllForUser(userId: number, now: Date): Promise<void>;
  deleteExpired(now: Date): Promise<number>;
}

export interface PasswordResetRepository {
  /** Remplace les demandes en cours de l'utilisateur : une seule demande valide à la fois. */
  replaceForUser(userId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<PasswordResetRecord | null>;
  markUsed(id: number, now: Date): Promise<boolean>;
}

export interface RefreshClaims { userId: number; jti: string; familyId: string }

export interface TokenService {
  signAccess(user: Pick<User, 'id' | 'permissions'>): string;
  signRefresh(claims: RefreshClaims & { expiresAt: Date }): string;
  /** Lève une erreur si le jeton est invalide ou expiré. */
  verifyAccess(token: string): Principal;
  verifyRefresh(token: string): RefreshClaims;
}

export interface CryptoService {
  uuid(): string;
  randomToken(): string;
  sha256(value: string): string;
}
