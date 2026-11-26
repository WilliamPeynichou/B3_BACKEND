export interface DomainEvents {
  'user.registered': { userId: number; email: string; firstname: string };
  'user.logged_in': { userId: number };
  'user.logged_out': { userId: number };
  'user.password_reset_requested': { userId: number; email: string; token: string; expiresAt: Date };
  'user.password_reset': { userId: number };
  'user.refresh_reuse_detected': { userId: number; familyId: string };
  'user.permissions_changed': { userId: number; by: number; before: string; after: string };
  'product.created': { productId: number; ownerId: number; name: string };
  'product.updated': { productId: number; by: number; replacedImg: string | null };
  'product.deleted': { productId: number; by: number; ownerId: number | null; img: string | null };
}

export type EventName = keyof DomainEvents;
export type EventHandler<K extends EventName> = (payload: DomainEvents[K]) => void | Promise<void>;
