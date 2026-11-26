import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness, type Harness } from '../support/harness';

let h: Harness;
before(async () => { h = await startHarness(); }, { timeout: 120_000 });
after(async () => { await h?.close(); });

const pw = 'Password123';
const register = (email: string) => h.request('POST', '/auth/register', { body: { email, password: pw, firstname: 'Test', lastname: 'User' } });
const login = (email: string, password = pw) => h.request('POST', '/auth/login', { body: { email, password } });
const codeOf = (res: { body: any }) => res.body?.error?.code;
const productForm = (name: string, price: string, image?: { type: string; bytes: number }) => {
  const form = new FormData();
  form.set('name', name);
  form.set('price', price);
  if (image) form.set('image', new Blob([new Uint8Array(image.bytes)], { type: image.type }), `pic.${image.type.split('/')[1]}`);
  return form;
};

test('santé, 404 JSON uniforme, JSON invalide, swagger', async () => {
  assert.equal((await h.request('GET', '/health')).status, 200);
  const missing = await h.request('GET', '/nope');
  assert.equal(missing.status, 404);
  assert.equal(codeOf(missing), 'NOT_FOUND');
  assert.ok(missing.body.error.requestId);
  const raw = await fetch(`${h.base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.equal(raw.status, 400);
  assert.equal(((await raw.json()) as any).error.code, 'VALIDATION_ERROR');
  assert.equal((await fetch(`${h.base}/docs/`)).status, 200);
});

test('inscription : session complète, validations par champ, doublon 409, sans fuite du hash', async () => {
  const ok = await register('alice@example.com');
  assert.equal(ok.status, 201);
  assert.ok(ok.body.data.accessToken && ok.body.data.refreshToken);
  assert.equal(ok.body.data.user.permissions, '3');
  assert.equal(JSON.stringify(ok.body).includes('password'), false);

  const weak = await h.request('POST', '/auth/register', { body: { email: 'weak@example.com', password: 'abc', firstname: 'A', lastname: 'B' } });
  assert.equal(weak.status, 400);
  assert.equal(codeOf(weak), 'VALIDATION_ERROR');
  assert.ok(weak.body.error.fields.some((f: any) => f.field === 'firstname'));
  assert.ok(weak.body.error.fields.some((f: any) => f.field === 'lastname'));

  const dup = await register('ALICE@example.com');
  assert.equal(dup.status, 409);
  assert.equal(codeOf(dup), 'CONFLICT');
});

test('connexion, /me, jeton absent ou falsifié', async () => {
  await register('bob@example.com');
  const session = await login('bob@example.com');
  assert.equal(session.status, 200);
  const me = await h.request('GET', '/auth/me', { token: session.body.data.accessToken });
  assert.equal(me.body.data.email, 'bob@example.com');
  assert.equal((await h.request('GET', '/auth/me')).status, 401);
  assert.equal((await h.request('GET', '/auth/me', { token: session.body.data.accessToken + 'x' })).status, 401);
  assert.equal((await h.request('GET', '/auth/me', { token: session.body.data.refreshToken })).status, 401, 'un refresh token ne sert pas d’access token');
  assert.equal((await h.request('POST', '/auth/refresh', { body: { refreshToken: session.body.data.accessToken } })).status, 401, 'un access token ne sert pas de refresh token');
  assert.equal(codeOf(await login('bob@example.com', 'Wrong12345')), 'UNAUTHENTICATED');
});

test('refresh : rotation, rejeu détecté, famille révoquée, logout', async () => {
  await register('carol@example.com');
  const first = (await login('carol@example.com')).body.data;
  const second = await h.request('POST', '/auth/refresh', { body: { refreshToken: first.refreshToken } });
  assert.equal(second.status, 200);
  assert.notEqual(second.body.data.refreshToken, first.refreshToken);

  const replay = await h.request('POST', '/auth/refresh', { body: { refreshToken: first.refreshToken } });
  assert.equal(replay.status, 401);
  assert.ok(h.events.some(event => event.name === 'user.refresh_reuse_detected'));
  assert.equal((await h.request('POST', '/auth/refresh', { body: { refreshToken: second.body.data.refreshToken } })).status, 401, 'toute la famille est révoquée');

  const third = (await login('carol@example.com')).body.data;
  assert.equal((await h.request('POST', '/auth/logout', { body: { refreshToken: third.refreshToken } })).status, 204);
  assert.equal((await h.request('POST', '/auth/logout', { body: { refreshToken: third.refreshToken } })).status, 204);
  assert.equal((await h.request('POST', '/auth/refresh', { body: { refreshToken: third.refreshToken } })).status, 401);
});

test('refresh : deux appels simultanés avec le même jeton, un seul gagne', async () => {
  await register('dave@example.com');
  const { refreshToken } = (await login('dave@example.com')).body.data;
  const results = await Promise.all(Array.from({ length: 4 }, () => h.request('POST', '/auth/refresh', { body: { refreshToken } })));
  assert.equal(results.filter(r => r.status === 200).length, 1);
});

test('verrouillage après 5 échecs', async () => {
  await register('erin@example.com');
  for (let i = 0; i < 5; i++) assert.equal((await login('erin@example.com', 'Wrong12345')).status, 401);
  const locked = await login('erin@example.com');
  assert.equal(locked.status, 403);
  await h.query("UPDATE users SET locked_until = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE email = 'erin@example.com'");
  assert.equal((await login('erin@example.com')).status, 200);
});

test('reset de mot de passe de bout en bout', async () => {
  await register('frank@example.com');
  const session = (await login('frank@example.com')).body.data;
  const unknown = await h.request('POST', '/auth/forgot-password', { body: { email: 'ghost@example.com' } });
  const known = await h.request('POST', '/auth/forgot-password', { body: { email: 'frank@example.com' } });
  assert.equal(unknown.status, 202);
  assert.deepEqual(unknown.body, known.body);

  const requested = h.events.filter(event => event.name === 'user.password_reset_requested').at(-1)!.payload as { token: string };
  const stored = await h.query<{ token_hash: string }>("SELECT token_hash FROM password_resets");
  assert.ok(stored.every(row => row.token_hash !== requested.token), 'le jeton n’est jamais stocké en clair');

  assert.equal((await h.request('POST', '/auth/reset-password', { body: { token: requested.token, password: 'weak' } })).status, 400);
  assert.equal((await h.request('POST', '/auth/reset-password', { body: { token: requested.token, password: 'NewPassword1' } })).status, 200);
  assert.equal((await h.request('POST', '/auth/reset-password', { body: { token: requested.token, password: 'NewPassword2' } })).status, 400);
  assert.equal((await login('frank@example.com')).status, 401);
  assert.equal((await login('frank@example.com', 'NewPassword1')).status, 200);
  assert.equal((await h.request('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } })).status, 401);
});

test('produits : CRUD, propriétaire seul, image, validation', async () => {
  const alice = (await login('alice@example.com')).body.data;
  const bob = (await login('bob@example.com')).body.data;

  assert.equal((await h.request('POST', '/products', { form: productForm('X', '1') })).status, 401);
  assert.equal((await h.request('POST', '/products', { token: alice.accessToken, form: productForm('', '1') })).status, 400);
  assert.equal((await h.request('POST', '/products', { token: alice.accessToken, form: productForm('X', '-3') })).status, 400);
  assert.equal((await h.request('POST', '/products', { token: alice.accessToken, form: productForm('X', '1.234') })).status, 400);
  assert.equal((await h.request('POST', '/products', { token: alice.accessToken, form: productForm('X', '1', { type: 'text/plain', bytes: 10 }) })).status, 400);
  assert.equal((await h.request('POST', '/products', { token: alice.accessToken, form: productForm('X', '1', { type: 'image/png', bytes: 6 * 1024 * 1024 }) })).status, 400);

  const created = await h.request('POST', '/products', { token: alice.accessToken, form: productForm('Lampe', '19.90', { type: 'image/png', bytes: 100 }) });
  assert.equal(created.status, 201);
  const id = created.body.data.id;
  assert.match(created.body.data.img, /^\/images\/product-[0-9a-f-]+\.png$/);
  assert.equal((await fetch(h.base.replace('/api', '') + created.body.data.img)).status, 200);
  assert.equal(created.body.data.ownerId, alice.user.id);

  assert.equal((await h.request('GET', `/products/${id}`)).body.data.name, 'Lampe');
  assert.equal((await h.request('GET', '/products/abc')).status, 400);
  assert.equal((await h.request('GET', '/products/99999')).status, 404);

  assert.equal((await h.request('PUT', `/products/${id}`, { token: bob.accessToken, form: productForm('Pirate', '1') })).status, 403);
  const updated = await h.request('PUT', `/products/${id}`, { token: alice.accessToken, form: productForm('Lampe 2', '21', { type: 'image/jpeg', bytes: 50 }) });
  assert.equal(updated.status, 200);
  assert.equal((await fetch(h.base.replace('/api', '') + created.body.data.img)).status, 404, 'ancienne image supprimée via événement');
  assert.equal((await h.request('PUT', '/products/99999', { token: alice.accessToken, form: productForm('X', '1') })).status, 404);

  assert.equal((await h.request('DELETE', `/products/${id}`, { token: alice.accessToken })).status, 403);
  const adminSession = (await login(h.admin.email, h.admin.password)).body.data;
  assert.equal((await h.request('PUT', `/products/${id}`, { token: adminSession.accessToken, form: productForm('Admin', '1') })).status, 403, 'même admin : pas le créateur');
  assert.equal((await h.request('DELETE', `/products/${id}`, { token: adminSession.accessToken })).status, 204);
  assert.equal((await fetch(h.base.replace('/api', '') + updated.body.data.img)).status, 404, 'image supprimée à la suppression');
  assert.equal((await h.request('DELETE', `/products/${id}`, { token: adminSession.accessToken })).status, 404);
});

test('produits : pagination, recherche, filtre prix, tri, LIKE échappé', async () => {
  const token = (await login('alice@example.com')).body.data.accessToken;
  for (const [name, price] of [['Chaise bois', '40'], ['Table bois', '120'], ['Lampe 100%', '15'], ['Lampe sol', '15.50']] as const) {
    assert.equal((await h.request('POST', '/products', { token, form: productForm(name, price) })).status, 201);
  }
  const page = await h.request('GET', '/products?limit=2&page=1&sort=price_asc');
  assert.equal(page.body.data.length, 2);
  assert.equal(page.body.meta.total >= 4, true);
  assert.equal(page.body.meta.limit, 2);
  assert.deepEqual(page.body.data.map((p: any) => p.price), [...page.body.data.map((p: any) => p.price)].sort((a: number, b: number) => a - b));

  assert.equal((await h.request('GET', '/products?search=bois')).body.meta.total, 2);
  assert.equal((await h.request('GET', '/products?search=100%25')).body.meta.total, 1, '% littéral');
  assert.equal((await h.request('GET', '/products?search=%25')).body.meta.total, 1, '% seul ne matche pas tout');
  assert.equal((await h.request('GET', '/products?minPrice=100')).body.meta.total, 1);
  assert.equal((await h.request('GET', '/products?minPrice=15&maxPrice=16')).body.meta.total, 2);
  assert.equal((await h.request('GET', '/products?limit=1000')).status, 400);
  assert.equal((await h.request('GET', '/products?sort=hack')).status, 400);
});

test('droits : seed admin, promotion, escalade bloquée, liste utilisateurs, masque 64 bits', async () => {
  const adminSession = (await login(h.admin.email, h.admin.password)).body.data;
  assert.equal(adminSession.user.role, 'admin');
  assert.equal(adminSession.user.permissions, '31');
  const alice = (await login('alice@example.com')).body.data;
  const bob = (await login('bob@example.com')).body.data;

  assert.equal((await h.request('GET', '/users', { token: alice.accessToken })).status, 403);
  const users = await h.request('GET', '/users?limit=2&search=example', { token: adminSession.accessToken });
  assert.equal(users.status, 200);
  assert.equal(users.body.data.length, 2);
  assert.equal(JSON.stringify(users.body).includes('password'), false);

  const put = (token: string, id: number, body: unknown) => h.request('PUT', `/users/${id}/permissions`, { token, body });
  assert.equal((await put(alice.accessToken, bob.user.id, { role: 'moderator' })).status, 403);
  assert.equal((await put(adminSession.accessToken, bob.user.id, { role: 'moderator', mask: '1' })).status, 400);
  assert.equal((await put(adminSession.accessToken, bob.user.id, { role: 'root' })).status, 400);
  assert.equal((await put(adminSession.accessToken, bob.user.id, { permissions: ['NOPE'] })).status, 400);
  assert.equal((await put(adminSession.accessToken, bob.user.id, { mask: '18446744073709551616' })).status, 400);
  assert.equal((await put(adminSession.accessToken, 99999, { role: 'user' })).status, 404);
  assert.equal((await put(adminSession.accessToken, adminSession.user.id, { role: 'user' })).status, 403, 'pas d’auto-rétrogradation');

  const promoted = await put(adminSession.accessToken, bob.user.id, { role: 'moderator' });
  assert.equal(promoted.status, 200);
  assert.equal(promoted.body.data.role, 'moderator');
  assert.equal((await h.request('GET', '/users', { token: bob.accessToken })).status, 403, 'ancien jeton : droits inchangés jusqu’au refresh');
  const refreshed = await h.request('POST', '/auth/refresh', { body: { refreshToken: bob.refreshToken } });
  assert.equal((await h.request('GET', '/users', { token: refreshed.body.data.accessToken })).status, 200);
  assert.ok(h.events.some(event => event.name === 'user.permissions_changed'));

  assert.equal((await put(refreshed.body.data.accessToken, alice.user.id, { role: 'admin' })).status, 403, 'un modérateur n’a pas ROLE_MANAGE');
  const beyond = await put(adminSession.accessToken, alice.user.id, { mask: '18446744073709551615' });
  assert.equal(beyond.status, 403, 'un admin ne peut pas accorder des bits qu’il ne possède pas');
  await h.query('UPDATE users SET permissions = 18446744073709551615 WHERE id = ?', [alice.user.id]);
  const full = await h.request('GET', '/auth/me', { token: alice.accessToken });
  assert.equal(full.body.data.permissions, '18446744073709551615', 'BIGINT UNSIGNED 64 bits lu sans perte');
  await put(adminSession.accessToken, alice.user.id, { role: 'user' });
});

test('en-têtes de sécurité et pas de X-Powered-By', async () => {
  const response = await fetch(`${h.base}/health`);
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});
