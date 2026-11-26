import type { Page } from '../../../core/domain/page';
import type { ListProductsQuery, NewProduct, Product, ProductChanges } from '../domain/entities';

export interface ProductRepository {
  create(product: NewProduct): Promise<Product>;
  findById(id: number): Promise<Product | null>;
  update(id: number, changes: ProductChanges): Promise<Product | null>;
  delete(id: number): Promise<boolean>;
  list(query: ListProductsQuery): Promise<Page<Product>>;
}
