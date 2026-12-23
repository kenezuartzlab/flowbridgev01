import { createFileRoute } from "@tanstack/react-router";

// Scheduler-only vote indexing. Public leaderboard reads never advance the indexer;
// this authenticated job keeps the tallies current between admin previews.
export const Route = createFileRoute("/api/public/hooks/sync-votes")({
  server: { handlers: {
    POST: async ({ request }) => {
      const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
      const denied = await authenticateCronRequest(request);
      if (denied) return Response.json({ error: "Unauthorized" }, { status: 401 });
      try {
        const { syncVotes } = await import("@/lib/ecosystem/voterRewards.server");
        const r = await syncVotes();
        return Response.json({ ok: true, halted: r.halted });
      } catch { return Response.json({ ok: false }, { status: 503 }); }
    },
  } },
});
