import { UnauthenticatedError } from '../../../core/domain/errors';
import type { Clock, EventPublisher } from '../../../core/ports/ports';
import type { SessionDto } from './dto';
import type { RefreshTokenRepository, TokenService, UserRepository } from './ports';
import type { SessionIssuer } from './session-issuer';

const INVALID = 'Refresh token invalide ou expiré';

/**
 * Rotation : chaque refresh token n'est valable qu'une fois. Un jeton déjà consommé qui revient
 * est un rejeu (vol probable) : toute la famille de jetons est révoquée et l'utilisateur doit se reconnecter.
 */
export class RefreshSession {
  constructor(
    private readonly users: UserRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly tokens: TokenService,
    private readonly sessions: SessionIssuer,
    private readonly events: EventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(refreshToken: string): Promise<SessionDto> {
    let claims;
    try {
      claims = this.tokens.verifyRefresh(refreshToken);
    } catch {
      throw new UnauthenticatedError(INVALID);
    }

    const record = await this.refreshTokens.findByJti(claims.jti);
    const now = this.clock.now();
    if (!record || record.userId !== claims.userId || record.familyId !== claims.familyId) throw new UnauthenticatedError(INVALID);
    if (record.revokedAt || record.expiresAt.getTime() <= now.getTime()) throw new UnauthenticatedError(INVALID);

    if (!(await this.refreshTokens.markUsed(record.jti, now))) {
      await this.refreshTokens.revokeFamily(record.familyId, now);
      await this.events.publish('user.refresh_reuse_detected', { userId: record.userId, familyId: record.familyId });
      throw new UnauthenticatedError('Session révoquée : veuillez vous reconnecter');
    }

    // Les droits sont relus en base : une promotion ou une rétrogradation s'applique dès le prochain refresh.
    const user = await this.users.findById(record.userId);
    if (!user) {
      await this.refreshTokens.revokeFamily(record.familyId, now);
      throw new UnauthenticatedError(INVALID);
    }
    return this.sessions.issue(user, record.familyId);
  }
}
