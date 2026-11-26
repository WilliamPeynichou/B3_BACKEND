import { unlink } from 'node:fs/promises';
import path from 'node:path';
import type { EventSubscriber, Logger } from '../../../core/ports/ports';

export const IMAGE_URL_PREFIX = '/images/';

export function createImageRemover(uploadDir: string, logger: Logger) {
  return async (publicPath: string | null): Promise<void> => {
    if (!publicPath?.startsWith(IMAGE_URL_PREFIX)) return;
    const file = path.join(uploadDir, path.basename(publicPath));
    try {
      await unlink(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') logger.warn({ err: error, file }, 'Suppression image impossible');
    }
  };
}

export function registerCatalogSubscribers(bus: EventSubscriber, deps: { removeImage: (publicPath: string | null) => Promise<void>; logger: Logger }): void {
  bus.subscribe('product.deleted', ({ img }) => deps.removeImage(img));
  bus.subscribe('product.updated', ({ replacedImg }) => deps.removeImage(replacedImg));
  bus.subscribe('product.created', ({ productId, ownerId }) => deps.logger.info({ productId, ownerId, event: 'audit' }, 'Produit créé'));
}
