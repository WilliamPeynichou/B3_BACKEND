export interface User {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  passwordHash: string;
  /** Source unique des droits. Le « rôle » affiché en est dérivé (voir roleLabel). */
  permissions: bigint;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  createdAt: Date;
}

export type NewUser = Pick<User, 'email' | 'firstname' | 'lastname' | 'passwordHash' | 'permissions'>;

export interface RefreshTokenRecord {
  jti: string;
  userId: number;
  /** Une « famille » = toute la chaîne de rotations issue d'une même connexion. */
  familyId: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
}

export interface PasswordResetRecord {
  id: number;
  userId: number;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
}
