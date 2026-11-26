import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryEventBus } from '../../src/core/infrastructure/in-memory-event-bus';
import { CreateProduct, DeleteProduct, ListProducts, UpdateProduct } from '../../src/contexts/catalog/application/use-cases';
import type { ProductRepository } from '../../src/contexts/catalog/application/ports';
import type { NewProduct, Product } from '../../src/contexts/catalog/domain/entities';
import { AppError } from '../../src/core/domain/errors';
import { Permission, ROLE_PRESETS } from '../../src/core/permissions/permissions';
import { RecordingEvents } from '../support/fakes';

const rejectsWith = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: unknown) => error instanceof AppError && error.code === code);

class FakeProducts implements ProductRepository {
  readonly rows: Product[] = [];
  private nextId = 1;
  async create(input: NewProduct) { const row = { id: this.nextId++, createdAt: new Date(0), ...input }; this.rows.push(row); return row; }
  async findById(id: number) { return this.rows.find(row => row.id === id) ?? null; }
  async update(id: number, changes: { name: string; price: number; img?: string }) { const row = await this.findById(id); if (row) Object.assign(row, changes); return row; }
  async delete(id: number) { const index = this.rows.findIndex(row => row.id === id); if (index < 0) return false; this.rows.splice(index, 1); return true; }
  async list() { return { items: [...this.rows], total: this.rows.length }; }
}

const owner = { userId: 7, permissions: ROLE_PRESETS.user };
const moderator = { userId: 8, permissions: ROLE_PRESETS.moderator };
const admin = { userId: 1, permissions: ROLE_PRESETS.admin };

function setup() {
  const products = new FakeProducts();
  const events = new RecordingEvents();
  return { products, events, create: new CreateProduct(products, events), update: new UpdateProduct(products, events), remove: new DeleteProduct(products, events) };
}

test('création : exige PRODUCT_CREATE, propriétaire = acteur, événement', async () => {
  const s = setup();
  await rejectsWith(s.create.execute({ principal: { userId: 7, permissions: 0n }, name: 'A', price: 1, img: null }), 'FORBIDDEN');
  const product = await s.create.execute({ principal: owner, name: 'A', price: 1, img: '/images/a.png' });
  assert.equal(product.ownerId, 7);
  assert.deepEqual(s.events.published, [{ name: 'product.created', payload: { productId: product.id, ownerId: 7, name: 'A' } }]);
});

test('modification : créateur seulement, même pour un admin', async () => {
  const s = setup();
  const product = await s.create.execute({ principal: owner, name: 'A', price: 1, img: null });
  await rejectsWith(s.update.execute({ principal: admin, id: product.id, changes: { name: 'B', price: 2 } }), 'FORBIDDEN');
  await rejectsWith(s.update.execute({ principal: { userId: 7, permissions: Permission.PRODUCT_CREATE }, id: product.id, changes: { name: 'B', price: 2 } }), 'FORBIDDEN');
  await rejectsWith(s.update.execute({ principal: owner, id: 999, changes: { name: 'B', price: 2 } }), 'NOT_FOUND');
  assert.equal((await s.update.execute({ principal: owner, id: product.id, changes: { name: 'B', price: 2 } })).name, 'B');
});

test('modification : remplacement d’image signalé dans l’événement', async () => {
  const s = setup();
  const product = await s.create.execute({ principal: owner, name: 'A', price: 1, img: '/images/old.png' });
  await s.update.execute({ principal: owner, id: product.id, changes: { name: 'A', price: 1, img: '/images/new.png' } });
  await s.update.execute({ principal: owner, id: product.id, changes: { name: 'A', price: 2 } });
  const updates = s.events.published.filter(event => event.name === 'product.updated').map(event => (event.payload as { replacedImg: string | null }).replacedImg);
  assert.deepEqual(updates, ['/images/old.png', null]);
});

test('suppression : PRODUCT_DELETE requis, événement porte l’image à nettoyer', async () => {
  const s = setup();
  const product = await s.create.execute({ principal: owner, name: 'A', price: 1, img: '/images/a.png' });
  await rejectsWith(s.remove.execute({ principal: owner, id: product.id }), 'FORBIDDEN');
  await s.remove.execute({ principal: moderator, id: product.id });
  const deleted = s.events.published.at(-1)!;
  assert.equal(deleted.name, 'product.deleted');
  assert.deepEqual(deleted.payload, { productId: product.id, by: 8, ownerId: 7, img: '/images/a.png' });
  await rejectsWith(s.remove.execute({ principal: admin, id: product.id }), 'NOT_FOUND');
});

test('liste : ne touche pas aux événements', async () => {
  const s = setup();
  await s.create.execute({ principal: owner, name: 'A', price: 1, img: null });
  assert.equal((await new ListProducts(s.products).execute({ page: 1, limit: 10, sort: 'newest' })).total, 1);
});

test('bus : un abonné en échec est journalisé sans bloquer les autres', async () => {
  const errors: unknown[] = [];
  const bus = new InMemoryEventBus({ info() {}, warn() {}, error: data => errors.push(data) });
  let reached = false;
  bus.subscribe('user.logged_in', () => { throw new Error('boom'); });
  bus.subscribe('user.logged_in', async () => { await Promise.reject(new Error('async')); });
  bus.subscribe('user.logged_in', () => { reached = true; });
  await bus.publish('user.logged_in', { userId: 1 });
  await bus.publish('user.logged_out', { userId: 1 });
  assert.ok(reached);
  assert.equal(errors.length, 2);
});
