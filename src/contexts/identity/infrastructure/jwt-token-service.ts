import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Principal } from '../../../core/permissions/access';
import { parseMask } from '../../../core/permissions/permissions';
import type { CryptoService, RefreshClaims, TokenService } from '../application/ports';

const ISSUER = 'express-api';

export interface JwtSettings { accessSecret: string; refreshSecret: string; accessTtlSeconds: number }

/**
 * Deux secrets distincts + claim `typ` : un refresh token ne peut jamais servir de jeton d'accès, et inversement.
 * L'algorithme est imposé à la vérification (HS256) pour fermer la porte aux attaques `alg: none` / confusion d'algorithme.
 */
export class JwtTokenService implements TokenService {
  constructor(private readonly settings: JwtSettings) {}

  signAccess(user: { id: number; permissions: bigint }): string {
    return jwt.sign({ typ: 'access', perms: user.permissions.toString() }, this.settings.accessSecret, {
      algorithm: 'HS256',
      issuer: ISSUER,
      subject: String(user.id),
      expiresIn: this.settings.accessTtlSeconds,
    });
  }

  signRefresh({ userId, jti, familyId, expiresAt }: RefreshClaims & { expiresAt: Date }): string {
    return jwt.sign({ typ: 'refresh', fid: familyId, exp: Math.floor(expiresAt.getTime() / 1000) }, this.settings.refreshSecret, {
      algorithm: 'HS256',
      issuer: ISSUER,
      subject: String(userId),
      jwtid: jti,
    });
  }

  verifyAccess(token: string): Principal {
    const payload = this.verify(token, this.settings.accessSecret, 'access');
    return { userId: this.userId(payload), permissions: parseMask(payload.perms) };
  }

  verifyRefresh(token: string): RefreshClaims {
    const payload = this.verify(token, this.settings.refreshSecret, 'refresh');
    if (typeof payload.jti !== 'string' || typeof payload.fid !== 'string') throw new Error('Refresh token mal formé');
    return { userId: this.userId(payload), jti: payload.jti, familyId: payload.fid };
  }

  private verify(token: string, secret: string, type: 'access' | 'refresh'): jwt.JwtPayload {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'], issuer: ISSUER });
    if (typeof payload === 'string' || payload.typ !== type) throw new Error('Type de jeton invalide');
    return payload;
  }

  private userId(payload: jwt.JwtPayload): number {
    const id = Number(payload.sub);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Sujet invalide');
    return id;
  }
}

export const nodeCrypto: CryptoService = {
  uuid: () => randomUUID(),
  randomToken: () => randomBytes(32).toString('hex'),
  sha256: value => createHash('sha256').update(value).digest('hex'),
};
