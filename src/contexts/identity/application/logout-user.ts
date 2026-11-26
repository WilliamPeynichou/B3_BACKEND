import type { Clock, EventPublisher } from '../../../core/ports/ports';
import type { RefreshTokenRepository, TokenService } from './ports';

/** Idempotent : un jeton invalide ou déjà révoqué ne produit pas d'erreur (le résultat voulu est atteint). */
export class LogoutUser {
  constructor(
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly tokens: TokenService,
    private readonly events: EventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(refreshToken: string): Promise<void> {
    let claims;
    try {
      claims = this.tokens.verifyRefresh(refreshToken);
    } catch {
      return;
    }
    const record = await this.refreshTokens.findByJti(claims.jti);
    if (!record || record.userId !== claims.userId) return;
    await this.refreshTokens.revokeFamily(record.familyId, this.clock.now());
    await this.events.publish('user.logged_out', { userId: record.userId });
  }
}
