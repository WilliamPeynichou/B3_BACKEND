export const Permission = {
  PRODUCT_CREATE: 1n << 0n,
  PRODUCT_UPDATE_OWN: 1n << 1n,
  PRODUCT_DELETE: 1n << 2n,
  USER_READ: 1n << 3n,
  ROLE_MANAGE: 1n << 4n,
} as const;

export type PermissionName = keyof typeof Permission;
export type RoleName = 'user' | 'moderator' | 'admin';

const MASK_64 = (1n << 64n) - 1n;
const ALL = Object.values(Permission).reduce((mask, bit) => mask | bit, 0n);
const USER = Permission.PRODUCT_CREATE | Permission.PRODUCT_UPDATE_OWN;

export const ROLE_PRESETS: Readonly<Record<RoleName, bigint>> = {
  user: USER,
  moderator: USER | Permission.PRODUCT_DELETE | Permission.USER_READ,
  admin: ALL,
};

export const PERMISSION_NAMES = Object.keys(Permission) as [PermissionName, ...PermissionName[]];
export const ROLE_NAMES = Object.keys(ROLE_PRESETS) as [RoleName, ...RoleName[]];

export const has = (mask: bigint, permission: bigint): boolean => (mask & permission) === permission;
export const grant = (mask: bigint, permissions: bigint): bigint => (mask | permissions) & MASK_64;
export const revoke = (mask: bigint, permissions: bigint): bigint => mask & ~permissions & MASK_64;
export const missing = (mask: bigint, required: bigint): bigint => required & ~mask & MASK_64;

export function parseMask(value: unknown): bigint {
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'bigint') throw new RangeError('Masque de permissions invalide');
  const text = String(value);
  if (!/^\d+$/.test(text)) throw new RangeError('Masque de permissions invalide');
  const mask = BigInt(text);
  if (mask > MASK_64) throw new RangeError('Le masque dépasse 64 bits');
  return mask;
}

export const namesOf = (mask: bigint): PermissionName[] => PERMISSION_NAMES.filter(name => has(mask, Permission[name]));

export const maskFromNames = (names: readonly PermissionName[]): bigint => names.reduce((mask, name) => mask | Permission[name], 0n);

export function roleLabel(mask: bigint): RoleName {
  if (has(mask, ROLE_PRESETS.admin)) return 'admin';
  if (has(mask, ROLE_PRESETS.moderator)) return 'moderator';
  return 'user';
}
