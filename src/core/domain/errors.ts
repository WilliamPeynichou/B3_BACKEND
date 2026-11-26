// Erreurs métier : la couche HTTP les traduit en code + format unique, les cas d'utilisation ne connaissent pas HTTP.
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export interface FieldIssue { field: string; message: string }

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: FieldIssue[],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(fields: FieldIssue[], message = 'Données invalides') { super('VALIDATION_ERROR', message, fields); }
}
export class UnauthenticatedError extends AppError {
  constructor(message = 'Authentification requise') { super('UNAUTHENTICATED', message); }
}
export class ForbiddenError extends AppError {
  constructor(message = 'Action non autorisée') { super('FORBIDDEN', message); }
}
export class NotFoundError extends AppError {
  constructor(what = 'Ressource') { super('NOT_FOUND', `${what} introuvable`); }
}
export class ConflictError extends AppError {
  constructor(message: string) { super('CONFLICT', message); }
}

export const STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};
