import type { Request, RequestHandler } from 'express';
import { UnauthenticatedError } from '../domain/errors';
import type { Principal } from '../permissions/access';

declare global {
  namespace Express {
    interface Request { principal?: Principal }
  }
}

export interface AccessTokenVerifier { verifyAccess(token: string): Principal }

export const createAuthenticate = (verifier: AccessTokenVerifier): RequestHandler => (req, _res, next) => {
  const [scheme, token] = req.headers.authorization?.split(' ') ?? [];
  if (scheme !== 'Bearer' || !token) throw new UnauthenticatedError('Jeton manquant');
  try {
    req.principal = verifier.verifyAccess(token);
  } catch {
    throw new UnauthenticatedError('Jeton invalide ou expiré');
  }
  next();
};

export const principalOf = (req: Request): Principal => {
  if (!req.principal) throw new UnauthenticatedError();
  return req.principal;
};
