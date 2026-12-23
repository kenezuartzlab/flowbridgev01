import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ sync: vi.fn(), auth: vi.fn() }))
vi.mock('@/lib/ecosystem/voterRewards.server', () => ({ syncVotes: mocks.sync }))
vi.mock('@/integrations/supabase/cron-auth', () => ({ authenticateCronRequest: mocks.auth }))
vi.mock('@tanstack/react-router', () => ({ createFileRoute: () => (options: unknown) => options }))

import { Route } from '@/routes/api/public/hooks/sync-votes'

const post = (Route as any).server.handlers.POST as (a: { request: Request }) => Promise<Response>
const req = () => new Request('https://x.test/api/public/hooks/sync-votes', { method: 'POST', body: '{}' })

describe('scheduled vote sync', () => {
  beforeEach(() => { mocks.sync.mockReset(); mocks.auth.mockReset() })
  it('rejects callers that are not the scheduler and never indexes', async () => {
    mocks.auth.mockResolvedValue(new Response('Unauthorized', { status: 401 }))
    const res = await post({ request: req() })
    expect(res.status).toBe(401)
    expect(mocks.sync).not.toHaveBeenCalled()
  })
  it('indexes new votes for the scheduler and returns no voter data', async () => {
    mocks.auth.mockResolvedValue(null)
    mocks.sync.mockResolvedValue({ halted: false, lastBlock: 123 })
    const res = await post({ request: req() })
    expect(await res.json()).toEqual({ ok: true, halted: false })
    expect(mocks.sync).toHaveBeenCalledTimes(1)
  })
})
