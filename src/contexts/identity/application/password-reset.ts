import { ValidationError } from '../../../core/domain/errors';
import type { Clock, EventPublisher, PasswordHasher } from '../../../core/ports/ports';
import { PASSWORD_RESET_TTL_MINUTES, assertStrongPassword, normalizeEmail } from '../domain/rules';
import type { CryptoService, PasswordResetRepository, RefreshTokenRepository, UserRepository } from './ports';

/** Répond toujours pareil, que l'email existe ou non : on n'expose pas la liste des comptes. */
export class RequestPasswordReset {
  constructor(
    private readonly users: UserRepository,
    private readonly resets: PasswordResetRepository,
    private readonly crypto: CryptoService,
    private readonly events: EventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(email: string): Promise<void> {
    const user = await this.users.findByEmail(normalizeEmail(email));
    if (!user) return;
    const token = this.crypto.randomToken();
    const expiresAt = new Date(this.clock.now().getTime() + PASSWORD_RESET_TTL_MINUTES * 60_000);
    await this.resets.replaceForUser(user.id, this.crypto.sha256(token), expiresAt);
    await this.events.publish('user.password_reset_requested', { userId: user.id, email: user.email, token, expiresAt });
  }
}

export class ResetPassword {
  constructor(
    private readonly users: UserRepository,
    private readonly resets: PasswordResetRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly hasher: PasswordHasher,
    private readonly crypto: CryptoService,
    private readonly events: EventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(input: { token: string; password: string }): Promise<void> {
    assertStrongPassword(input.password);
    const now = this.clock.now();
    const record = await this.resets.findByTokenHash(this.crypto.sha256(input.token));
    const invalid = new ValidationError([{ field: 'token', message: 'Lien invalide ou expiré' }], 'Lien invalide ou expiré');
    if (!record || record.usedAt || record.expiresAt.getTime() <= now.getTime()) throw invalid;
    if (!(await this.resets.markUsed(record.id, now))) throw invalid; // usage concurrent : un seul gagne

    await this.users.updatePassword(record.userId, await this.hasher.hash(input.password));
    await this.users.clearFailedLogins(record.userId);
    // Un mot de passe réinitialisé = possible compromission : toutes les sessions existantes sont coupées.
    await this.refreshTokens.revokeAllForUser(record.userId, now);
    await this.events.publish('user.password_reset', { userId: record.userId });
  }
}
