import { ForbiddenError, NotFoundError } from '../../../core/domain/errors';
import { requirePermission, type Principal } from '../../../core/permissions/access';
import { Permission, has, missing } from '../../../core/permissions/permissions';
import type { EventPublisher } from '../../../core/ports/ports';
import { toUserDto, type UserDto } from './dto';
import type { UserRepository } from './ports';

export class SetUserPermissions {
  constructor(
    private readonly users: UserRepository,
    private readonly events: EventPublisher,
  ) {}

  async execute(input: { actor: Principal; targetId: number; permissions: bigint }): Promise<UserDto> {
    const { actor, targetId, permissions: next } = input;
    requirePermission(actor, Permission.ROLE_MANAGE);

    const target = await this.users.findById(targetId);
    if (!target) throw new NotFoundError('Utilisateur');

    if (missing(actor.permissions, target.permissions) !== 0n) throw new ForbiddenError('Cet utilisateur a des droits que vous ne possédez pas');
    const added = missing(target.permissions, next);
    if (missing(actor.permissions, added) !== 0n) throw new ForbiddenError('Vous ne pouvez pas accorder un droit que vous ne possédez pas');
    if (actor.userId === targetId && !has(next, Permission.ROLE_MANAGE)) throw new ForbiddenError('Vous ne pouvez pas retirer votre propre droit de gestion des rôles');

    const before = target.permissions;
    const updated = await this.users.updatePermissions(targetId, next);
    if (!updated) throw new NotFoundError('Utilisateur');
    await this.events.publish('user.permissions_changed', {
      userId: targetId,
      by: actor.userId,
      before: before.toString(),
      after: next.toString(),
    });
    return toUserDto(updated);
  }
}
