import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ leaderboard: vi.fn() }));
vi.mock('@/lib/campaign/participantApi.server', () => ({ getLeaderboard: mocks.leaderboard }));
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }));
import { Route } from '@/routes/api/campaigns.leaderboard';

const walletA = '0x1111111111111111111111111111111111111111';
const walletB = '0x2222222222222222222222222222222222222222';

describe('public campaign leaderboard privacy', () => {
  it('returns rank-scoped aliases and scores without participant wallets', async () => {
    mocks.leaderboard.mockResolvedValue([
      { rank: 1, wallet: walletA, campaignPoints: 50 },
      { rank: 2, wallet: walletB, campaignPoints: 25 },
    ]);
    const route = Route as unknown as { server: { handlers: { GET: (args: { request: Request }) => Promise<Response> } } };
    const response = await route.server.handlers.GET({ request: new Request('https://flowbridge.space/api/campaigns/leaderboard?limit=2') });

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toEqual({
      success: true,
      total: 2,
      rows: [
        { rank: 1, participant: 'Participant #1', campaignPoints: 50 },
        { rank: 2, participant: 'Participant #2', campaignPoints: 25 },
      ],
    });
    expect(JSON.stringify(data)).not.toContain(walletA);
    expect(JSON.stringify(data)).not.toContain(walletB);
  });
});
