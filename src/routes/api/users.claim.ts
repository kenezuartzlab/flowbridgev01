import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/users/claim")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { getAuthUser, jsonResponse, unauthorized } = await import("@/lib/api-auth.server");
        const user = await getAuthUser(request);
        if (!user) return unauthorized();
        return jsonResponse({ error: "Legacy off-chain claims are retired. Open Earn to claim verified Mainnet allocations with your wallet.", code: "LEGACY_CLAIM_RETIRED" }, 410);
      },
    },
  },
});
