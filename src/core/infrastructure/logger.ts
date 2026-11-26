import pino from 'pino';
import type { Logger } from '../ports/ports';

export function createLogger(level: string, pretty: boolean): Logger & { pino: pino.Logger } {
  const base = pino({
    level,
    // Jamais de secrets dans les logs.
    redact: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token', '*.refreshToken'],
    ...(pretty ? { transport: { target: 'pino-pretty', options: { colorize: true, singleLine: true } } } : {}),
  });
  const wrap = (fn: (obj: object, msg?: string) => void) => (data: object | string, message?: string) =>
    typeof data === 'string' ? fn({}, data) : fn(data, message);
  return {
    pino: base,
    info: wrap(base.info.bind(base)),
    warn: wrap(base.warn.bind(base)),
    error: wrap(base.error.bind(base)),
  };
}
