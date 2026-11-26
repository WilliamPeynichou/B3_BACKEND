import { z } from 'zod';
import { idParams, paginationQuery, searchText } from '../../../core/http/schemas';
import { PRODUCT_SORTS } from '../domain/entities';

const price = z.preprocess(
  value => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.coerce
    .number()
    .finite()
    .min(0)
    .max(99_999_999.99)
    .refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, 'Maximum 2 décimales'),
);

export const productBodySchema = z.object({ name: z.string().trim().min(1).max(150), price });
export const productIdParams = idParams;

export const listProductsQuery = paginationQuery.extend({
  search: searchText.optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(PRODUCT_SORTS).default('newest'),
});
