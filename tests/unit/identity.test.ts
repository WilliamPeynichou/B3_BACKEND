import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SessionIssuer } from '../../src/contexts/identity/application/session-issuer';
import { RegisterUser } from '../../src/contexts/identity/application/register-user';
import { LoginUser } from '../../src/contexts/identity/application/login-user';
import { RefreshSession } from '../../src/contexts/identity/application/refresh-session';
import { LogoutUser } from '../../src/contexts/identity/application/logout-user';
import { RequestPasswordReset, ResetPassword } from '../../src/contexts/identity/application/password-reset';
import { MAX_FAILED_ATTEMPTS } from '../../src/contexts/identity/domain/rules';
import { ROLE_PRESETS } from '../../src/core/permissions/permissions';
import { AppError } from '../../src/core/domain/errors';
import { FakeClock, FakeRefreshTokens, FakeResets, FakeTokens, FakeUsers, RecordingEvents, fakeCrypto, fakeHasher } from '../support/fakes';

function setup() {
  const clock = new FakeClock();
  const events = new RecordingEvents();
  const users = new FakeUsers();
  const refreshTokens = new FakeRefreshTokens();
  const resets = new FakeResets();
  const tokens = new FakeTokens();
  const sessions = new SessionIssuer(tokens, refreshTokens, fakeCrypto, clock, { refreshTtlDays: 5, accessTtlSeconds: 900 });
  return {
    clock, events, users, refreshTokens, resets,
    register: new RegisterUser(users, fakeHasher, sessions, events),
    login: new LoginUser(users, fakeHasher, sessions, events, clock),
    refresh: new RefreshSession(users, refreshTokens, tokens, sessions, events, clock),
    logout: new LogoutUser(refreshTokens, tokens, events, clock),
    requestReset: new RequestPasswordReset(users, resets, fakeCrypto, events, clock),
    reset: new ResetPassword(users, resets, refreshTokens, fakeHasher, fakeCrypto, events, clock),
  };
}

const rejectsWith = (promise: Promise<unknown>, code: string) =>
  assert.rejects(promise, (error: unknown) => error instanceof AppError && error.code === code);

const input = { email: 'a@b.fr', password: 'Password1', firstname: 'Ann', lastname: 'Lee' };

test('register : droits user, email normalisé, événement publié, session retournée', async () => {
  const s = setup();
  const session = await s.register.execute({ ...input, email: '  A@B.fr ' });
  assert.equal(session.user.email, 'a@b.fr');
  assert.equal(session.user.permissions, ROLE_PRESETS.user.toString());
  assert.equal(session.user.role, 'user');
  assert.equal(session.expiresIn, 900);
  assert.deepEqual(s.events.names(), ['user.registered']);
  assert.ok(!('passwordHash' in session.user));
});

test('register : mot de passe faible et email déjà pris refusés', async () => {
  const s = setup();
  await rejectsWith(s.register.execute({ ...input, password: 'abc' }), 'VALIDATION_ERROR');
  await s.register.execute(input);
  await rejectsWith(s.register.execute({ ...input, email: 'A@B.FR' }), 'CONFLICT');
});

test('login : succès, mauvais mot de passe et email inconnu partagent le même message', async () => {
  const s = setup();
  await s.register.execute(input);
  assert.ok((await s.login.execute({ email: input.email, password: input.password })).accessToken);
  const wrong = await s.login.execute({ email: input.email, password: 'Nope1234' }).catch((e: AppError) => e);
  const unknown = await s.login.execute({ email: 'x@y.fr', password: 'Nope1234' }).catch((e: AppError) => e);
  assert.equal((wrong as AppError).code, 'UNAUTHENTICATED');
  assert.equal((wrong as AppError).message, (unknown as AppError).message);
});

test('login : verrouillage après 5 échecs puis déverrouillage après expiration', async () => {
  const s = setup();
  await s.register.execute(input);
  for (let i = 0; i < MAX_FAILED_ATTEMPTS; i++) await rejectsWith(s.login.execute({ email: input.email, password: 'Bad12345' }), 'UNAUTHENTICATED');
  await rejectsWith(s.login.execute({ email: input.email, password: input.password }), 'FORBIDDEN');
  s.clock.advance(16);
  assert.ok((await s.login.execute({ email: input.email, password: input.password })).accessToken);
  assert.equal(s.users.rows[0]!.failedLoginAttempts, 0);
});

test('refresh : rotation, ancien jeton rejoué = famille entière révoquée', async () => {
  const s = setup();
  const first = await s.register.execute(input);
  const second = await s.refresh.execute(first.refreshToken);
  assert.notEqual(second.refreshToken, first.refreshToken);
  await rejectsWith(s.refresh.execute(first.refreshToken), 'UNAUTHENTICATED');
  assert.ok(s.events.names().includes('user.refresh_reuse_detected'));
  await rejectsWith(s.refresh.execute(second.refreshToken), 'UNAUTHENTICATED');
});

test('refresh : jeton expiré, invalide ou utilisateur supprimé refusés', async () => {
  const s = setup();
  const session = await s.register.execute(input);
  await rejectsWith(s.refresh.execute('garbage'), 'UNAUTHENTICATED');
  s.clock.advance(6 * 24 * 60);
  await rejectsWith(s.refresh.execute(session.refreshToken), 'UNAUTHENTICATED');
  const s2 = setup();
  const other = await s2.register.execute(input);
  s2.users.rows.length = 0;
  await rejectsWith(s2.refresh.execute(other.refreshToken), 'UNAUTHENTICATED');
});

test('refresh : les droits sont relus en base', async () => {
  const s = setup();
  const session = await s.register.execute(input);
  s.users.rows[0]!.permissions = ROLE_PRESETS.admin;
  assert.equal((await s.refresh.execute(session.refreshToken)).user.role, 'admin');
});

test('logout : révoque la session, idempotent', async () => {
  const s = setup();
  const session = await s.register.execute(input);
  await s.logout.execute(session.refreshToken);
  await s.logout.execute(session.refreshToken);
  await s.logout.execute('garbage');
  await rejectsWith(s.refresh.execute(session.refreshToken), 'UNAUTHENTICATED');
});

test('reset password : jeton à usage unique, révoque les sessions, débloque le compte', async () => {
  const s = setup();
  const session = await s.register.execute(input);
  await s.requestReset.execute(input.email);
  const event = s.events.published.find(item => item.name === 'user.password_reset_requested')!.payload as { token: string };
  await s.reset.execute({ token: event.token, password: 'NewPassword1' });
  assert.ok((await s.login.execute({ email: input.email, password: 'NewPassword1' })).accessToken);
  await rejectsWith(s.refresh.execute(session.refreshToken), 'UNAUTHENTICATED');
  await rejectsWith(s.reset.execute({ token: event.token, password: 'Another1234' }), 'VALIDATION_ERROR');
});

test('reset password : email inconnu silencieux, jeton expiré ou mot de passe faible refusés', async () => {
  const s = setup();
  await s.register.execute(input);
  await s.requestReset.execute('nobody@x.fr');
  assert.equal(s.resets.rows.length, 0);
  await s.requestReset.execute(input.email);
  const event = s.events.published.find(item => item.name === 'user.password_reset_requested')!.payload as { token: string };
  await rejectsWith(s.reset.execute({ token: event.token, password: 'weak' }), 'VALIDATION_ERROR');
  s.clock.advance(61);
  await rejectsWith(s.reset.execute({ token: event.token, password: 'NewPassword1' }), 'VALIDATION_ERROR');
});

test('reset password : une nouvelle demande invalide la précédente', async () => {
  const s = setup();
  await s.register.execute(input);
  await s.requestReset.execute(input.email);
  const first = (s.events.published.find(item => item.name === 'user.password_reset_requested')!.payload as { token: string }).token;
  await s.requestReset.execute(input.email);
  await rejectsWith(s.reset.execute({ token: first, password: 'NewPassword1' }), 'VALIDATION_ERROR');
});
