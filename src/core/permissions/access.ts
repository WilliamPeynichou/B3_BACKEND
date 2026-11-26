import { ForbiddenError } from '../domain/errors';
import { has } from './permissions';

export interface Principal { userId: number; permissions: bigint }

export function requirePermission(principal: Principal, permission: bigint, message = 'Action non autorisée'): void {
  if (!has(principal.permissions, permission)) throw new ForbiddenError(message);
}
