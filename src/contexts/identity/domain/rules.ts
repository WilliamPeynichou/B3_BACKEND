import { ValidationError } from '../../../core/domain/errors';
import type { User } from './entities';

// --- Email ---------------------------------------------------------------------------------

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

// --- Politique de mot de passe -------------------------------------------------------------

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128; // bcrypt tronque au-delà de 72 octets ; on borne pour éviter les abus CPU

export function passwordViolations(password: string): string[] {
  const violations: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) violations.push(`Au moins ${PASSWORD_MIN_LENGTH} caractères`);
  if (password.length > PASSWORD_MAX_LENGTH) violations.push(`Au plus ${PASSWORD_MAX_LENGTH} caractères`);
  if (!/[a-z]/.test(password)) violations.push('Au moins une minuscule');
  if (!/[A-Z]/.test(password)) violations.push('Au moins une majuscule');
  if (!/[0-9]/.test(password)) violations.push('Au moins un chiffre');
  return violations;
}

export function assertStrongPassword(password: string): void {
  const violations = passwordViolations(password);
  if (violations.length > 0) throw new ValidationError(violations.map(message => ({ field: 'password', message })), 'Mot de passe trop faible');
}

// --- Verrouillage après échecs de connexion ------------------------------------------------

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MINUTES = 15;

export const isLocked = (user: Pick<User, 'lockedUntil'>, now: Date): boolean =>
  user.lockedUntil !== null && user.lockedUntil.getTime() > now.getTime();

/** Nouvel état après un échec. Un verrou expiré repart de zéro pour que l'utilisateur ne soit pas re-verrouillé dès la 1re erreur. */
export function afterFailedAttempt(user: Pick<User, 'failedLoginAttempts' | 'lockedUntil'>, now: Date): { attempts: number; lockedUntil: Date | null } {
  const expired = user.lockedUntil !== null && user.lockedUntil.getTime() <= now.getTime();
  const attempts = (expired ? 0 : user.failedLoginAttempts) + 1;
  const lockedUntil = attempts >= MAX_FAILED_ATTEMPTS ? new Date(now.getTime() + LOCK_DURATION_MINUTES * 60_000) : null;
  return { attempts, lockedUntil };
}

export const PASSWORD_RESET_TTL_MINUTES = 60;
