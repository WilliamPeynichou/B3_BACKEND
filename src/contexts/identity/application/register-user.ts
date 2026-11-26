import { ConflictError } from '../../../core/domain/errors';
import { ROLE_PRESETS } from '../../../core/permissions/permissions';
import type { EventPublisher, PasswordHasher } from '../../../core/ports/ports';
import { assertStrongPassword, normalizeEmail } from '../domain/rules';
import type { SessionDto } from './dto';
import type { UserRepository } from './ports';
import type { SessionIssuer } from './session-issuer';

export interface RegisterInput { email: string; password: string; firstname: string; lastname: string }

export class RegisterUser {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionIssuer,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: RegisterInput): Promise<SessionDto> {
    assertStrongPassword(input.password);
    const email = normalizeEmail(input.email);
    if (await this.users.findByEmail(email)) throw new ConflictError('Cet email est déjà utilisé');

    // Le dépôt re-vérifie l'unicité (contrainte SQL) : deux inscriptions simultanées ne passent pas toutes les deux.
    const user = await this.users.create({
      email,
      firstname: input.firstname.trim(),
      lastname: input.lastname.trim(),
      passwordHash: await this.hasher.hash(input.password),
      permissions: ROLE_PRESETS.user,
    });
    await this.events.publish('user.registered', { userId: user.id, email: user.email, firstname: user.firstname });
    return this.sessions.issue(user);
  }
}
