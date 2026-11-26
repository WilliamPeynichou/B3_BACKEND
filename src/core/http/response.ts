import type { Response } from 'express';

export interface PageMeta { page: number; limit: number; total: number; totalPages: number }

export const ok = <T>(res: Response, data: T, status = 200): void => {
  res.status(status).json({ success: true, data });
};

export const paginated = <T>(res: Response, items: T[], query: { page: number; limit: number }, total: number): void => {
  const meta: PageMeta = { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) };
  res.status(200).json({ success: true, data: items, meta });
};
