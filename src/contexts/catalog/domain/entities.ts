export interface Product {
  id: number;
  name: string;
  price: number;
  img: string | null;
  ownerId: number | null;
  createdAt: Date;
}

export type NewProduct = Pick<Product, 'name' | 'price' | 'img'> & { ownerId: number };
export type ProductChanges = Pick<Product, 'name' | 'price'> & { img?: string };

export type ProductSort = 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'name';
export const PRODUCT_SORTS: [ProductSort, ...ProductSort[]] = ['newest', 'oldest', 'price_asc', 'price_desc', 'name'];

export interface ListProductsQuery {
  page: number;
  limit: number;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: ProductSort;
}
