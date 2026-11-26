import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startHarness } from '../support/harness';

test('rate limit : 429 au-delà du plafond sur les routes d’authentification', { timeout: 120_000 }, async () => {
  const h = await startHarness({ RATE_LIMIT_AUTH_MAX: '3' });
  try {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await h.request('POST', '/auth/forgot-password', { body: { email: 'spam@example.com' } })).status);
    assert.deepEqual(statuses, [202, 202, 202, 429, 429]);
    const blocked = await h.request('POST', '/auth/login', { body: { email: 'a@b.fr', password: 'x' } });
    assert.equal(blocked.body.error.code, 'RATE_LIMITED');
    assert.equal((await h.request('GET', '/health')).status, 200, 'les routes publiques non-auth ne sont pas limitées');
  } finally {
    await h.close();
  }
});
