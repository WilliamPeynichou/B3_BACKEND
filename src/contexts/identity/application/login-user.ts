import { ForbiddenError, UnauthenticatedError } from '../../../core/domain/errors';
import type { Clock, EventPublisher, PasswordHasher } from '../../../core/ports/ports';
import { afterFailedAttempt, isLocked, normalizeEmail } from '../domain/rules';
import type { SessionDto } from './dto';
import type { UserRepository } from './ports';
import type { SessionIssuer } from './session-issuer';

const INVALID_CREDENTIALS = 'Email ou mot de passe incorrect';

export class LoginUser {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionIssuer,
    private readonly events: EventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(input: { email: string; password: string }): Promise<SessionDto> {
    const user = await this.users.findByEmail(normalizeEmail(input.email));
    if (!user) {
      // Même coût CPU qu'un vrai compte : on ne révèle pas par le temps de réponse qu'un email n'existe pas.
      this.dummyHash ??= this.hasher.hash('dummy-password-for-timing');
      await this.hasher.verify(input.password, await this.dummyHash);
      throw new UnauthenticatedError(INVALID_CREDENTIALS);
    }

    const now = this.clock.now();
    if (isLocked(user, now)) throw new ForbiddenError('Compte temporairement verrouillé suite à trop de tentatives, réessayez plus tard');

    if (!(await this.hasher.verify(input.password, user.passwordHash))) {
      const { attempts, lockedUntil } = afterFailedAttempt(user, now);
      await this.users.recordFailedLogin(user.id, attempts, lockedUntil);
      throw new UnauthenticatedError(INVALID_CREDENTIALS);
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) await this.users.clearFailedLogins(user.id);
    await this.events.publish('user.logged_in', { userId: user.id });
    return this.sessions.issue(user);
  }
}
