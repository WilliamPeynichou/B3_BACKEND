import { ForbiddenError, NotFoundError } from '../../../core/domain/errors';
import type { Page } from '../../../core/domain/page';
import { requirePermission, type Principal } from '../../../core/permissions/access';
import { Permission, has } from '../../../core/permissions/permissions';
import type { EventPublisher } from '../../../core/ports/ports';
import type { ListProductsQuery, ProductChanges } from '../domain/entities';
import { toProductDto, type ProductDto } from './dto';
import type { ProductRepository } from './ports';

export class CreateProduct {
  constructor(private readonly products: ProductRepository, private readonly events: EventPublisher) {}

  async execute(input: { principal: Principal; name: string; price: number; img: string | null }): Promise<ProductDto> {
    requirePermission(input.principal, Permission.PRODUCT_CREATE);
    const product = await this.products.create({ name: input.name, price: input.price, img: input.img, ownerId: input.principal.userId });
    await this.events.publish('product.created', { productId: product.id, ownerId: input.principal.userId, name: product.name });
    return toProductDto(product);
  }
}

export class UpdateProduct {
  constructor(private readonly products: ProductRepository, private readonly events: EventPublisher) {}

  async execute(input: { principal: Principal; id: number; changes: ProductChanges }): Promise<ProductDto> {
    const { principal, id, changes } = input;
    const existing = await this.products.findById(id);
    if (!existing) throw new NotFoundError('Produit');
    if (existing.ownerId !== principal.userId || !has(principal.permissions, Permission.PRODUCT_UPDATE_OWN)) {
      throw new ForbiddenError('Seul le créateur du produit peut le modifier');
    }
    const previousImg = existing.img;
    const updated = await this.products.update(id, changes);
    if (!updated) throw new NotFoundError('Produit');
    const replacedImg = changes.img !== undefined && previousImg !== changes.img ? previousImg : null;
    await this.events.publish('product.updated', { productId: id, by: principal.userId, replacedImg });
    return toProductDto(updated);
  }
}

export class DeleteProduct {
  constructor(private readonly products: ProductRepository, private readonly events: EventPublisher) {}

  async execute(input: { principal: Principal; id: number }): Promise<void> {
    requirePermission(input.principal, Permission.PRODUCT_DELETE);
    const existing = await this.products.findById(input.id);
    if (!existing || !(await this.products.delete(input.id))) throw new NotFoundError('Produit');
    await this.events.publish('product.deleted', { productId: input.id, by: input.principal.userId, ownerId: existing.ownerId, img: existing.img });
  }
}

export class GetProduct {
  constructor(private readonly products: ProductRepository) {}

  async execute(id: number): Promise<ProductDto> {
    const product = await this.products.findById(id);
    if (!product) throw new NotFoundError('Produit');
    return toProductDto(product);
  }
}

export class ListProducts {
  constructor(private readonly products: ProductRepository) {}

  async execute(query: ListProductsQuery): Promise<Page<ProductDto>> {
    const page = await this.products.list(query);
    return { items: page.items.map(toProductDto), total: page.total };
  }
}
