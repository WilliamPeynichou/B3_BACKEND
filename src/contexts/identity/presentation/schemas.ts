import { z } from 'zod';
import { ValidationError } from '../../../core/domain/errors';
import { PERMISSION_NAMES, ROLE_NAMES, ROLE_PRESETS, maskFromNames, parseMask } from '../../../core/permissions/permissions';
import { paginationQuery, searchText } from '../../../core/http/schemas';

const email = z.string().trim().pipe(z.email().max(150));
const name = z.string().trim().min(2).max(150);

export const registerSchema = z.object({
  email,
  password: z.string().min(1).max(128),
  firstname: name,
  lastname: name,
});

export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const refreshSchema = z.object({ refreshToken: z.string().min(1).max(2048) });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: z.string().min(1).max(200), password: z.string().min(1).max(128) });
export const listUsersQuery = paginationQuery.extend({ search: searchText.optional() });

export const permissionsSchema = z
  .object({
    role: z.enum(ROLE_NAMES).optional(),
    permissions: z.array(z.enum(PERMISSION_NAMES)).optional(),
    mask: z.string().regex(/^\d+$/).optional(),
  })
  .refine(body => [body.role, body.permissions, body.mask].filter(value => value !== undefined).length === 1, {
    message: 'Fournir exactement un champ parmi role, permissions, mask',
  });

export function resolveMask(body: z.infer<typeof permissionsSchema>): bigint {
  if (body.role) return ROLE_PRESETS[body.role];
  if (body.permissions) return maskFromNames(body.permissions);
  try {
    return parseMask(body.mask);
  } catch {
    throw new ValidationError([{ field: 'mask', message: 'Entier non signé 64 bits attendu' }]);
  }
}
