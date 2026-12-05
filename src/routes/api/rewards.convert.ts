import { createFileRoute } from '@tanstack/react-router';

/** Off-chain profile conversion is retired; only verified on-chain claims pay FLOW. */
export const Route = createFileRoute('/api/rewards/convert')({
  server: { handlers: {
    POST: async ({ request }) => {
      const { getAuthUser, jsonResponse, unauthorized } = await import('@/lib/api-auth.server');
      const user = await getAuthUser(request);
      if (!user) return unauthorized();
      return jsonResponse({ error: 'Off-chain conversion is retired. Open Earn for verified Mainnet round claims or credited Vault V2 FLOW.', code: 'LEGACY_CONVERSION_RETIRED' }, 410);
    },
  } },
});
