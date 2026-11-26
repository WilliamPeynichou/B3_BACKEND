import type { Clock } from '../../../core/ports/ports';
import type { User } from '../domain/entities';
import { toUserDto, type SessionDto } from './dto';
import type { CryptoService, RefreshTokenRepository, TokenService } from './ports';

export interface SessionSettings { refreshTtlDays: number; accessTtlSeconds: number }

/** Crée une paire de jetons et enregistre le refresh token. Partagé par register, login et refresh. */
export class SessionIssuer {
  constructor(
    private readonly tokens: TokenService,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly crypto: CryptoService,
    private readonly clock: Clock,
    private readonly settings: SessionSettings,
  ) {}

  async issue(user: User, familyId: string = this.crypto.uuid()): Promise<SessionDto> {
    const jti = this.crypto.uuid();
    const expiresAt = new Date(this.clock.now().getTime() + this.settings.refreshTtlDays * 86_400_000);
    await this.refreshTokens.create({ jti, userId: user.id, familyId, expiresAt, usedAt: null, revokedAt: null });
    return {
      user: toUserDto(user),
      accessToken: this.tokens.signAccess(user),
      refreshToken: this.tokens.signRefresh({ userId: user.id, jti, familyId, expiresAt }),
      tokenType: 'Bearer',
      expiresIn: this.settings.accessTtlSeconds,
    };
  }
}
