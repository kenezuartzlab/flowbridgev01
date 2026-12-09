import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { readOpsJson } from '@/lib/admin/opsRead';
import { getIdToken } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { FileCheck, RefreshCw } from 'lucide-react';
import { FUNDING_STEPS, type FundingStep } from '@/lib/rewards/programBacking';

type Tally = { rows: number; points: number; wallets?: number } | null;
type Open = { id: string; status: string; hash: string; points: number; rows: number; wallets?: number; proposedByViewer: boolean } | null;
type State = {
  program: string; released: boolean; viewerRole: string;
  budget: { ceilingPoints: number; reservedPoints: number; status: string; fundingVerified: boolean } | null;
  vault: { freeFlow: number; liabilitiesFlow: number; paused: boolean; blockNumber: string } | null;
  encumbered: { uncredited: number; pinned: number } | null;
  candidates: Tally; pinnedUnfunded: Tally; fundedUncredited: Tally; heldInLane: number | null;
  openBacking: Open; openFunding: Open;
  confirmedBackings: { id: string; points: number; rows: number; confirmedAt: string | null; block: string | null }[];
  step: FundingStep;
};
const n = (v: number | null | undefined) => (v === null || v === undefined ? 'UNKNOWN' : v.toLocaleString('en-US'));
const ACTOR = { ANY_ADMIN: 'Any Ops admin', SUPER_ADMIN: 'Super Admin', OWNER: 'Owner release', NONE: 'None' } as const;
const LABEL: Partial<Record<FundingStep['kind'], string>> = { PROPOSE_BACKING: 'Verify backing', APPROVE_BACKING: 'Approve backing', CONFIRM_BACKING: 'Confirm backing', PROPOSE_FUNDING: 'Fund verified awards', APPROVE_FUNDING: 'Approve funding', CONFIRM_FUNDING: 'Confirm funding' };

/** Program backing → funding steps for Vault V2. Off-chain approvals only; never signs or moves FLOW. */
export function CoreSwapBackingPanel({ wallet, onChanged }: { wallet?: string; onChanged?: () => void }) {
  const q = useQuery({ queryKey: ['ops-core-swap-backing', wallet], queryFn: () => readOpsJson<State>('/api/admin/rewards-control', wallet, 30_000, 'backing-state'), retry: false });
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const running = useRef(false);
  const act = async (body: Record<string, unknown>, done: string) => {
    if (running.current) return;
    running.current = true; setBusy(true); setMessage('');
    try {
      const token = await getIdToken();
      if (!token || !wallet) throw new Error('Sign in and connect the wallet bound to your Ops account.');
      const r = await fetch('/api/admin/rewards-control', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'x-wallet-address': wallet, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const json = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(json.error ?? 'Action stopped safely; nothing was changed.');
      setMessage(done);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Action stopped safely; nothing was changed.'); }
    finally { running.current = false; setBusy(false); void q.refetch(); onChanged?.(); }
  };
  const s = q.data, step = s?.step;
  const run = () => {
    if (!s || !step) return;
    const b = s.openBacking, f = s.openFunding;
    switch (step.kind) {
      case 'PROPOSE_BACKING': return void act({ action: 'backing-propose', programId: s.program }, 'Backing proposed. A different Super Admin must approve it. Nothing was funded or sent.');
      case 'APPROVE_BACKING': return b && void act({ action: 'backing-approve', id: b.id, hash: b.hash }, 'Backing approved. Confirm it against the live vault next.');
      case 'CONFIRM_BACKING': return b && void act({ action: 'backing-confirm', id: b.id, hash: b.hash }, 'Backing confirmed against the live vault. Fund the verified awards next.');
      case 'PROPOSE_FUNDING': return void act({ action: 'propose', programId: s.program, lane: 'VAULT_V2' }, 'Funding snapshot created. A different Super Admin must approve it.');
      case 'APPROVE_FUNDING': return f && void act({ action: 'approve', id: f.id }, 'Funding approved. Confirm it next.');
      case 'CONFIRM_FUNDING': return f && void act({ action: 'confirm', id: f.id, hash: f.hash }, 'Awards funded. Prepare one Vault V2 batch below. No FLOW was sent.');
      default: return;
    }
  };
  const open = step?.kind.endsWith('FUNDING') ? s?.openFunding : s?.openBacking;
  return <div role="region" aria-label="Core Swap funding for Vault V2" className="min-w-0 rounded-md border border-hairline p-3">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <h3 className="min-w-0 text-sm font-bold">Core Swap funding → Vault V2</h3>
      <Button variant="ghost" size="sm" aria-label="Refresh funding state" disabled={busy || q.isFetching} onClick={() => void q.refetch()}><RefreshCw className="h-4 w-4" /></Button>
    </div>
    {q.isError ? <p role="alert" className="mt-2 break-words text-sm text-destructive">{q.error.message}</p> : q.isLoading || !s || !step ? <p role="status" className="mt-2 text-sm text-muted">Reading funding state…</p> : <>
      <p className="mt-2 text-xs font-semibold uppercase text-muted">Next action · {ACTOR[step.actor]}</p>
      <p className="mt-1 break-words text-sm font-bold">{step.title}</p>
      <p className="mt-1 break-words text-sm text-muted">{step.detail}</p>
      {open && <p className="mt-2 break-all text-xs text-muted">{n(open.rows)} awards · {n(open.points)} PTS · {open.status} · hash {open.hash}</p>}
      {step.gate && <p role="status" className="mt-2 break-words text-sm text-warning">{step.gate}</p>}
      {LABEL[step.kind] && <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={busy || !step.viewerCan} title={step.gate ?? undefined} onClick={run}><FileCheck />{LABEL[step.kind]}</Button>
        {step.kind === 'APPROVE_BACKING' && s.openBacking && <Button variant="outline" disabled={busy || !step.viewerCan} onClick={() => void act({ action: 'backing-reject', id: s.openBacking?.id, hash: s.openBacking?.hash }, 'Backing proposal rejected. Nothing changed.')}>Reject</Button>}
        {step.kind === 'APPROVE_FUNDING' && s.openFunding && <Button variant="outline" disabled={busy || !step.viewerCan} onClick={() => void act({ action: 'reject', id: s.openFunding?.id }, 'Funding snapshot rejected. Nothing changed.')}>Reject</Button>}
      </div>}
      {message && <p role="status" className="mt-3 break-words text-sm text-warning">{message}</p>}
      <ol className="mt-3 space-y-1 text-xs">{FUNDING_STEPS.map((label, i) => {
        const done = !['NOT_RELEASED', 'UNKNOWN', 'NONE'].includes(step.kind) && i < step.index, current = !['NOT_RELEASED', 'UNKNOWN', 'NONE'].includes(step.kind) && i === step.index;
        return <li key={label} aria-current={current ? 'step' : undefined} className={current ? 'font-bold text-foreground' : 'text-muted'}>{i + 1}. {label}{done ? ' ✓' : current ? ' ← now' : ''}</li>;
      })}</ol>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        {([
          ['Verified, not yet backed', s.candidates ? `${n(s.candidates.rows)} awards · ${n(s.candidates.points)} PTS` : 'UNKNOWN'],
          ['Backed, not yet funded', s.pinnedUnfunded ? `${n(s.pinnedUnfunded.rows)} · ${n(s.pinnedUnfunded.points)} PTS` : 'UNKNOWN'],
          ['Funded, ready to prepare', s.fundedUncredited ? `${n(s.fundedUncredited.rows)} · ${n(s.fundedUncredited.points)} PTS` : 'UNKNOWN'],
          ['Held (evidence or wallet)', n(s.heldInLane)],
          ['Vault free FLOW', s.vault ? `${n(s.vault.freeFlow)}${s.vault.paused ? ' · PAUSED' : ''}` : 'UNKNOWN'],
          ['Already committed', s.encumbered ? `${n(s.encumbered.uncredited + s.encumbered.pinned)} PTS` : s.released ? 'UNKNOWN' : '—'],
          ['Program ceiling', s.budget ? `${n(s.budget.reservedPoints)} / ${n(s.budget.ceilingPoints)} PTS` : 'UNKNOWN'],
          ['Program backing', s.confirmedBackings.length ? `${n(s.confirmedBackings.reduce((t, b) => t + b.points, 0))} PTS verified` : 'Not verified'],
        ] as const).map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-muted">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}
      </dl>
      <p className="mt-3 break-words text-xs text-muted">Only BOT Mainnet 677 verified awards are counted; testnet and unverified awards are never funded. Vault free FLOW is not program funding until a backing is confirmed. Credited batches are history, and FLOW is claimable only after the publisher's transaction is confirmed on-chain. Nothing here signs or sends FLOW.</p>
    </>}
  </div>;
}
