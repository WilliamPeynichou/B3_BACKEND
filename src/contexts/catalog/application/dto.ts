import type { Product } from '../domain/entities';

export interface ProductDto {
  id: number;
  name: string;
  price: number;
  img: string | null;
  ownerId: number | null;
  createdAt: string;
}

export const toProductDto = (product: Product): ProductDto => ({
  id: product.id,
  name: product.name,
  price: product.price,
  img: product.img,
  ownerId: product.ownerId,
  createdAt: product.createdAt.toISOString(),
});
