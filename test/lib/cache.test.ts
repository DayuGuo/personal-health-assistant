import { describe, expect, it, vi } from 'vitest';
import { cacheKey, getCachedDetailed } from '../../src/lib/cache';
import { createMockEnv } from '../helpers/mock-env';

const cacheEnv = () =>
  createMockEnv({
    access_token: 'test-access',
    refresh_token: 'first-health-grant',
    expires_at: '2000000000',
  });
const changeGrant = async (env: ReturnType<typeof cacheEnv>) => {
  const old = await env.TOKENS.get<Record<string, unknown>>('health:token-bundle', 'json');
  await env.TOKENS.put(
    'health:token-bundle',
    JSON.stringify({
      ...old,
      accessToken: 'replacement-access',
      refreshToken: 'replacement-grant',
    }),
  );
};

describe('cacheKey', () => {
  it('returns the endpoint as-is when there are no args', () => {
    expect(cacheKey('/1/user/-/profile.json')).toBe('/1/user/-/profile.json');
  });

  it('serializes args in alphabetical order', () => {
    expect(cacheKey('/x', { b: '2', a: '1' })).toBe('/x?a=1&b=2');
  });

  it('filters out undefined and null values', () => {
    expect(cacheKey('/x', { a: '1', b: undefined, c: null })).toBe('/x?a=1');
  });

  it('stringifies non-string values', () => {
    expect(cacheKey('/x', { limit: 10, days: 7 })).toBe('/x?days=7&limit=10');
  });
});

describe('Health grant cache isolation', () => {
  it('uses separate cache entries when the grant changes and ignores unscoped legacy records', async () => {
    const env = cacheEnv();
    await env.CACHE.put(
      'health-cache:v2:shared-key',
      JSON.stringify({
        data: 'legacy',
        fetchedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 300000).toISOString(),
      }),
    );

    const fetchFirst = vi.fn(async () => 'first account');
    expect((await getCachedDetailed(env, 'shared-key', fetchFirst)).data).toBe('first account');
    expect((await getCachedDetailed(env, 'shared-key', fetchFirst)).freshness.cache_hit).toBe(true);
    expect(fetchFirst).toHaveBeenCalledTimes(1);

    await changeGrant(env);
    const fetchSecond = vi.fn(async () => 'replacement account');
    expect(await getCachedDetailed(env, 'shared-key', fetchSecond)).toMatchObject({
      data: 'replacement account',
      freshness: { cache_hit: false, cache_state: 'miss' },
    });
    expect(fetchSecond).toHaveBeenCalledTimes(1);
  });

  it('does not cache an in-flight result after the grant is replaced', async () => {
    const env = cacheEnv();
    const result = await getCachedDetailed(env, 'shared-key', async () => {
      await changeGrant(env);
      return 'in-flight record';
    });
    expect(result.freshness.cache_state).toBe('unavailable');
    expect(env.CACHE.put).not.toHaveBeenCalled();
  });
});
