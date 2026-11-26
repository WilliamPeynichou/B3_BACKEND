import { namesOf, roleLabel } from '../../../core/permissions/permissions';
import type { User } from '../domain/entities';

/** Vue exposée au client : jamais de hash ni de compteur interne. Le masque est une chaîne (JSON ne gère pas BigInt). */
export interface UserDto {
  id: number;
  email: string;
  firstname: string;
  lastname: string;
  role: string;
  permissions: string;
  permissionNames: string[];
  createdAt: string;
}

export const toUserDto = (user: User): UserDto => ({
  id: user.id,
  email: user.email,
  firstname: user.firstname,
  lastname: user.lastname,
  role: roleLabel(user.permissions),
  permissions: user.permissions.toString(),
  permissionNames: namesOf(user.permissions),
  createdAt: user.createdAt.toISOString(),
});

export interface SessionDto {
  user: UserDto;
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  /** Durée de vie du jeton d'accès, en secondes. */
  expiresIn: number;
}
