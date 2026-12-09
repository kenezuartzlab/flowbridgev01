import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CoreSwapBackingPanel } from './CoreSwapBackingPanel';
import { coreSwapFundingStep, type BackingRole } from '@/lib/rewards/programBacking';

const W = '0x971e7790fe6c8f77dc666bb05d4aeda362653f94';
const z = { rows: 0, points: 0 };
function html(role: BackingRole, over: Record<string, unknown> = {}) {
  const base = { released: true, program: 'CORE_SWAP', candidates: { rows: 100, points: 9015, wallets: 5 }, pinnedUnfunded: z, fundedUncredited: z, openBacking: null, openFunding: null, ...over } as Omit<Parameters<typeof coreSwapFundingStep>[0], 'viewerRole'>;
  const state = { ...base, viewerRole: role, heldInLane: 10, budget: { ceilingPoints: 1_000_000, reservedPoints: 1057, status: 'ACTIVE', fundingVerified: false }, vault: { freeFlow: 1_006_902, liabilitiesFlow: 1103, paused: false, blockNumber: '32700000' }, encumbered: { uncredited: 0, pinned: 0 }, confirmedBackings: [], step: coreSwapFundingStep({ ...base, viewerRole: role }) };
  const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  qc.setQueryData(['ops-core-swap-backing', W], state);
  return renderToString(<QueryClientProvider client={qc}><CoreSwapBackingPanel wallet={W} /></QueryClientProvider>);
}

/** 'enabled' | 'disabled' | null (absent) for the button ending with this label. */
function button(h: string, label: string) {
  const tag = h.split('<button').find(b => b.split('</button>')[0]?.endsWith(label));
  return tag ? (/^[^>]*\sdisabled=""/.test(tag) ? 'disabled' : 'enabled') : null;
}

describe('Core Swap funding panel', () => {
  it('lets an operator start backing verification with exact live counts and no completed batch shown as pending', () => {
    const h = html('internal_operator');
    expect(h).toContain('Verify CORE_SWAP backing for 100 awards (9,015 PTS)');
    expect(button(h, 'Verify backing')).toBe('enabled');
    expect(h).toContain('1,006,902');
    expect(h).toContain('1,057 / 1,000,000 PTS');
    expect(h).toContain('Not verified');
    expect(h).not.toMatch(/pending/i);
  });
  it('blocks the proposer from approving and names the required role', () => {
    const open = { id: 'b', status: 'PROPOSED', hash: 'ab'.repeat(32), points: 9015, rows: 100, wallets: 5, proposedByViewer: true };
    const h = html('internal_operator', { candidates: z, openBacking: open });
    expect(button(h, 'Approve backing')).toBe('disabled');
    expect(h).toContain('Needs the Super Admin account with its bound wallet.');
    expect(h).toContain('break-all');
    expect(button(html('super_admin', { candidates: z, openBacking: { ...open, proposedByViewer: false } }), 'Approve backing')).toBe('enabled');
  });
  it('offers no button when the workflow is not released or nothing is left', () => {
    expect(button(html('super_admin', { released: false }), 'Verify backing')).toBeNull();
    expect(html('super_admin', { released: false })).toContain('not released yet');
    expect(html('super_admin', { candidates: z })).toContain('No verified unfunded Vault V2 awards');
  });
});
