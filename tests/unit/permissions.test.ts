import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GetCurrentUser, ListUsers } from '../../src/contexts/identity/application/read-users';
import { SetUserPermissions } from '../../src/contexts/identity/application/set-user-permissions';
import { AppError } from '../../src/core/domain/errors';
import { Permission, ROLE_PRESETS, grant, has, maskFromNames, missing, namesOf, parseMask, revoke, roleLabel } from '../../src/core/permissions/permissions';
import { FakeUsers, RecordingEvents } from '../support/fakes';

const rejectsWith = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: unknown) => error instanceof AppError && error.code === code);

test('bits : distincts, opérateurs, 64 bits sans perte', () => {
  const bits = Object.values(Permission);
  assert.equal(new Set(bits).size, bits.length);
  for (const bit of bits) assert.equal(bit & (bit - 1n), 0n);
  let mask = grant(0n, Permission.PRODUCT_CREATE | Permission.PRODUCT_DELETE);
  assert.ok(has(mask, Permission.PRODUCT_DELETE));
  mask = revoke(mask, Permission.PRODUCT_DELETE);
  assert.ok(!has(mask, Permission.PRODUCT_DELETE) && has(mask, Permission.PRODUCT_CREATE));
  const top = 1n << 63n;
  assert.equal(parseMask(top.toString()), top);
  assert.equal(parseMask(((1n << 64n) - 1n).toString()), (1n << 64n) - 1n);
  assert.throws(() => parseMask((1n << 64n).toString()), RangeError);
  for (const bad of ['-1', '1.5', 'abc', '', null, undefined, {}]) assert.throws(() => parseMask(bad), RangeError);
  assert.equal(revoke((1n << 64n) - 1n, top), (1n << 63n) - 1n);
});

test('missing, names et rôles', () => {
  assert.equal(missing(ROLE_PRESETS.user, ROLE_PRESETS.admin), ROLE_PRESETS.admin & ~ROLE_PRESETS.user);
  assert.equal(missing(ROLE_PRESETS.admin, ROLE_PRESETS.user), 0n);
  assert.equal(maskFromNames(['PRODUCT_CREATE', 'ROLE_MANAGE']), Permission.PRODUCT_CREATE | Permission.ROLE_MANAGE);
  assert.deepEqual(namesOf(Permission.USER_READ | Permission.PRODUCT_CREATE), ['PRODUCT_CREATE', 'USER_READ']);
  assert.equal(roleLabel(ROLE_PRESETS.user), 'user');
  assert.equal(roleLabel(ROLE_PRESETS.moderator), 'moderator');
  assert.equal(roleLabel(ROLE_PRESETS.admin), 'admin');
  assert.equal(ROLE_PRESETS.user, 3n);
  assert.equal(ROLE_PRESETS.admin, 31n);
});

function setup() {
  const users = new FakeUsers();
  const events = new RecordingEvents();
  const admin = users.add({ email: 'admin@x.fr', permissions: ROLE_PRESETS.admin });
  const moderator = users.add({ email: 'mod@x.fr', permissions: ROLE_PRESETS.moderator });
  const user = users.add({ email: 'user@x.fr', permissions: ROLE_PRESETS.user });
  const principal = (u: { id: number; permissions: bigint }) => ({ userId: u.id, permissions: u.permissions });
  return { users, events, admin, moderator, user, principal, set: new SetUserPermissions(users, events) };
}

test('permissions : admin promeut un user, événement avant/après', async () => {
  const s = setup();
  const result = await s.set.execute({ actor: s.principal(s.admin), targetId: s.user.id, permissions: ROLE_PRESETS.moderator });
  assert.equal(result.role, 'moderator');
  assert.deepEqual(s.events.published[0], {
    name: 'user.permissions_changed',
    payload: { userId: s.user.id, by: s.admin.id, before: ROLE_PRESETS.user.toString(), after: ROLE_PRESETS.moderator.toString() },
  });
});

test('permissions : sans ROLE_MANAGE refusé', async () => {
  const s = setup();
  await rejectsWith(s.set.execute({ actor: s.principal(s.moderator), targetId: s.user.id, permissions: ROLE_PRESETS.moderator }), 'FORBIDDEN');
  assert.equal(s.events.published.length, 0);
});

test('permissions : pas d’escalade (accorder un bit qu’on n’a pas)', async () => {
  const s = setup();
  const delegate = s.users.add({ email: 'd@x.fr', permissions: Permission.ROLE_MANAGE | Permission.PRODUCT_CREATE });
  await rejectsWith(s.set.execute({ actor: s.principal(delegate), targetId: s.user.id, permissions: ROLE_PRESETS.user | Permission.PRODUCT_DELETE }), 'FORBIDDEN');
  assert.equal(s.user.permissions, ROLE_PRESETS.user);
});

test('permissions : on ne touche pas un utilisateur plus puissant, ni son propre ROLE_MANAGE', async () => {
  const s = setup();
  const delegate = s.users.add({ email: 'd@x.fr', permissions: Permission.ROLE_MANAGE | Permission.PRODUCT_CREATE });
  await rejectsWith(s.set.execute({ actor: s.principal(delegate), targetId: s.admin.id, permissions: 0n }), 'FORBIDDEN');
  await rejectsWith(s.set.execute({ actor: s.principal(s.admin), targetId: s.admin.id, permissions: ROLE_PRESETS.user }), 'FORBIDDEN');
});

test('permissions : cible inconnue, retrait de droits autorisé', async () => {
  const s = setup();
  await rejectsWith(s.set.execute({ actor: s.principal(s.admin), targetId: 999, permissions: 0n }), 'NOT_FOUND');
  const result = await s.set.execute({ actor: s.principal(s.admin), targetId: s.moderator.id, permissions: ROLE_PRESETS.user });
  assert.equal(result.role, 'user');
});

test('lecture : me relit la base ; liste exige USER_READ', async () => {
  const s = setup();
  const me = await new GetCurrentUser(s.users).execute({ userId: s.user.id, permissions: 0n });
  assert.equal(me.permissions, ROLE_PRESETS.user.toString());
  const list = new ListUsers(s.users);
  await rejectsWith(list.execute(s.principal(s.user), { page: 1, limit: 10 }), 'FORBIDDEN');
  assert.equal((await list.execute(s.principal(s.moderator), { page: 1, limit: 10 })).total, 3);
  await rejectsWith(new GetCurrentUser(s.users).execute({ userId: 999, permissions: 0n }), 'NOT_FOUND');
});
