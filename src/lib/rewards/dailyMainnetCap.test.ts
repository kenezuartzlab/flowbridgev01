import { beforeEach, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ filters: new Map<string, unknown>(), rows: [] as { chain_id: number; points: number }[], error: null as string | null }));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: { from: () => {
  const q = { select: () => q, eq: (k: string, v: unknown) => { mock.filters.set(k, v); return q; }, in: () => q, order: () => q, range: async () => ({ data: mock.rows.filter(r => r.chain_id === mock.filters.get('chain_id')), error: mock.error }) }; return q;
} } }));
vi.mock('@/lib/appConfig.server', () => ({ getRewardSettings: vi.fn() }));
import { awardedCoreSwapPointsToday, refereeQualifiedState } from './flowPointsV2Ledger.server';
beforeEach(() => { mock.filters.clear(); mock.error = null; mock.rows = [{ chain_id: 968, points: 1000 }, { chain_id: 677, points: 5 }]; });
it('testnet same-wallet/day cannot consume the Mainnet 1000-point allowance', async () => {
  expect(await awardedCoreSwapPointsToday('wallet', '2026-12-05')).toBe(5);
  expect(mock.filters.get('chain_id')).toBe(677);
});
it('referral qualification ignores testnet points', async () => { expect((await refereeQualifiedState('u')).qualifiedSwapCount).toBe(1); });
it('daily usage and referral reads fail closed on errors', async () => {
  mock.error = 'offline'; await expect(awardedCoreSwapPointsToday('wallet', 'day')).rejects.toThrow(); await expect(refereeQualifiedState('u')).rejects.toThrow();
});