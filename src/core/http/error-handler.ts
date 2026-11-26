import type { ErrorRequestHandler, RequestHandler, Response } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { AppError, NotFoundError, STATUS_BY_CODE, type ErrorCode, type FieldIssue } from '../domain/errors';
import type { Logger } from '../ports/ports';

const send = (res: Response, requestId: string, status: number, code: ErrorCode, message: string, fields?: FieldIssue[]): void => {
  res.status(status).json({ success: false, error: { code, message, ...(fields ? { fields } : {}), requestId } });
};

const httpStatus = (error: unknown): number | undefined => {
  if (typeof error !== 'object' || error === null || !('status' in error)) return undefined;
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : undefined;
};

export const notFoundHandler: RequestHandler = () => {
  throw new NotFoundError('Route');
};

export const createErrorHandler = (logger: Logger): ErrorRequestHandler => (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const requestId = String(req.id ?? '');

  if (error instanceof AppError) {
    send(res, requestId, STATUS_BY_CODE[error.code], error.code, error.message, error.fields);
    return;
  }
  if (error instanceof ZodError) {
    const fields = error.issues.map(issue => ({ field: issue.path.join('.') || 'body', message: issue.message }));
    send(res, requestId, 400, 'VALIDATION_ERROR', 'Données invalides', fields);
    return;
  }
  if (error instanceof MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'Fichier trop volumineux (5 Mo max)' : 'Upload invalide';
    send(res, requestId, 400, 'VALIDATION_ERROR', message, [{ field: error.field ?? 'image', message }]);
    return;
  }
  const status = httpStatus(error);
  if (status) {
    const message = status === 413 ? 'Corps de requête trop volumineux' : 'Requête invalide';
    send(res, requestId, status, 'VALIDATION_ERROR', message);
    return;
  }

  logger.error({ err: error, requestId, method: req.method, url: req.originalUrl }, 'Erreur non gérée');
  send(res, requestId, 500, 'INTERNAL_ERROR', 'Erreur interne du serveur');
};
