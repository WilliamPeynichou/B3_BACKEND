import { unlink } from 'node:fs/promises';
import { Router, type RequestHandler } from 'express';
import { principalOf } from '../../../core/http/auth';
import { ok, paginated } from '../../../core/http/response';
import type { CreateProduct, DeleteProduct, GetProduct, ListProducts, UpdateProduct } from '../application/use-cases';
import { listProductsQuery, productBodySchema, productIdParams } from './schemas';
import { imagePath } from './upload';

export interface CatalogUseCases {
  create: CreateProduct;
  update: UpdateProduct;
  remove: DeleteProduct;
  get: GetProduct;
  list: ListProducts;
}

const discard = async (file: Express.Multer.File | undefined): Promise<void> => {
  if (file) await unlink(file.path).catch(() => undefined);
};

export function createProductsRouter(uc: CatalogUseCases, authenticate: RequestHandler, upload: RequestHandler): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const query = listProductsQuery.parse(req.query);
    const page = await uc.list.execute(query);
    paginated(res, page.items, query, page.total);
  });

  router.get('/:id', async (req, res) => {
    ok(res, await uc.get.execute(productIdParams.parse(req.params).id));
  });

  router.post('/', authenticate, upload, async (req, res) => {
    try {
      const body = productBodySchema.parse(req.body);
      ok(res, await uc.create.execute({ principal: principalOf(req), ...body, img: imagePath(req.file) }), 201);
    } catch (error) {
      await discard(req.file);
      throw error;
    }
  });

  router.put('/:id', authenticate, upload, async (req, res) => {
    try {
      const { id } = productIdParams.parse(req.params);
      const body = productBodySchema.parse(req.body);
      const img = imagePath(req.file);
      ok(res, await uc.update.execute({ principal: principalOf(req), id, changes: { ...body, ...(img ? { img } : {}) } }));
    } catch (error) {
      await discard(req.file);
      throw error;
    }
  });

  router.delete('/:id', authenticate, async (req, res) => {
    await uc.remove.execute({ principal: principalOf(req), id: productIdParams.parse(req.params).id });
    res.status(204).end();
  });

  return router;
}
