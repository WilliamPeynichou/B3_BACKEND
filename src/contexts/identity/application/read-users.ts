import { NotFoundError } from '../../../core/domain/errors';
import type { Principal } from '../../../core/permissions/access';
import { requirePermission } from '../../../core/permissions/access';
import { Permission } from '../../../core/permissions/permissions';
import { toUserDto, type UserDto } from './dto';
import type { Page } from '../../../core/domain/page';
import type { UserRepository } from './ports';

/** /auth/me : relit l'utilisateur en base, donc reflète ses droits actuels (le jeton peut dater de 15 min). */
export class GetCurrentUser {
  constructor(private readonly users: UserRepository) {}

  async execute(principal: Principal): Promise<UserDto> {
    const user = await this.users.findById(principal.userId);
    if (!user) throw new NotFoundError('Utilisateur');
    return toUserDto(user);
  }
}

export class ListUsers {
  constructor(private readonly users: UserRepository) {}

  async execute(principal: Principal, query: { page: number; limit: number; search?: string }): Promise<Page<UserDto>> {
    requirePermission(principal, Permission.USER_READ);
    const page = await this.users.list(query);
    return { items: page.items.map(toUserDto), total: page.total };
  }
}
