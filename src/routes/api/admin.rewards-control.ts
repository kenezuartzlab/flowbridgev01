import { createFileRoute } from "@tanstack/react-router";

// Ops → Rewards Control Center. Admin-gated; off-chain funding workflow only.
export const Route = createFileRoute("/api/admin/rewards-control")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { requireAdmin } = await import("@/lib/admin/adminGate.server");
        const { jsonResponse } = await import("@/lib/api-auth.server");
        const gate = await requireAdmin(request);
        if (!gate.ok) return gate.response;
        try {
          const m = await import("@/lib/rewards/controlCenter.server");
          return jsonResponse({ ...(await m.readControlCenter(gate.admin)), viewer: { role: gate.admin.role } });
        } catch {
          return jsonResponse({ error: "Control center is temporarily unavailable." }, 503);
        }
      },
      POST: async ({ request }) => {
        const { requireAdmin } = await import("@/lib/admin/adminGate.server");
        const { jsonResponse } = await import("@/lib/api-auth.server");
        const gate = await requireAdmin(request);
        if (!gate.ok) return gate.response;
        const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const id = typeof b.id === "string" && /^[0-9a-f-]{36}$/i.test(b.id) ? b.id : "";
        try {
          const m = await import("@/lib/rewards/controlCenter.server");
          let r: { ok: boolean } & Record<string, unknown>;
          switch (b.action) {
            case "propose": r = await m.proposeFunding(gate.admin, String(b.programId ?? ""), typeof b.note === "string" ? b.note.slice(0, 500) : undefined, b.lane === "VAULT_V2" ? "VAULT_V2" : "LEGACY_V1"); break;
            case "backing-state": { const q = await import("@/lib/rewards/programBacking.server"); r = { ok: true, ...(await q.readBackingState(gate.admin)) }; break; }
            case "backing-propose": { const q = await import("@/lib/rewards/programBacking.server"); r = await q.proposeBacking(gate.admin, String(b.programId ?? ""), typeof b.note === "string" ? b.note.slice(0, 500) : undefined); break; }
            case "backing-approve": case "backing-reject": { const q = await import("@/lib/rewards/programBacking.server"); r = await q.decideBacking(gate.admin, id, b.action === "backing-approve" ? "APPROVED" : "REJECTED", String(b.hash ?? "")); break; }
            case "backing-confirm": { const q = await import("@/lib/rewards/programBacking.server"); r = await q.confirmBacking(gate.admin, id, String(b.hash ?? "")); break; }
            case "approve": case "reject": r = await m.decideFunding(gate.admin, id, b.action); break;
            case "confirm": r = await m.confirmFunding(gate.admin, id, String(b.hash ?? "")); break;
            case "resolve-exception": r = await m.resolveException(gate.admin, id); break;
            case "automation": r = await m.setAutomationPolicy(gate.admin, { programId: String(b.programId ?? ""), suspended: b.suspended as boolean | undefined, perRunCap: b.perRunCap as number | undefined, dailyCap: b.dailyCap as number | undefined }); break;
            case "sweep": r = { ok: true, summary: await m.runOpsSweep(`manual:${gate.admin.email}`) }; break;
            case "evidence-list": r = { ok: true, ...(await m.readEvidenceReviews(gate.admin)) }; break;
            case 'evidence-group-propose': r=await m.groupedEvidenceReview(gate.admin,{action:'propose',ids:Array.isArray(b.ids)?b.ids.filter((x):x is string=>typeof x==='string' && /^[0-9a-f-]{36}$/i.test(x)):[],rationale:String(b.rationale??''),uncertainty:String(b.uncertainty??'')}); break;
            case 'evidence-group-approve': case 'evidence-group-reject': r=await m.groupedEvidenceReview(gate.admin,{action:b.action==='evidence-group-approve'?'APPROVED':'REJECTED',groupId:id,rationale:typeof b.note==='string'?b.note.slice(0,1000):undefined}); break;
            case 'evidence-batch-propose': case 'evidence-batch-approve': case 'evidence-batch-reject': r=await m.batchEvidenceReview(gate.admin,Array.isArray(b.ids)?b.ids.filter((x):x is string=>typeof x==='string' && /^[0-9a-f-]{36}$/i.test(x)):[],b.action==='evidence-batch-propose'?'propose':b.action==='evidence-batch-approve'?'APPROVED':'REJECTED',{rationale:String(b.rationale??''),uncertainty:String(b.uncertainty??''),priceSource:typeof b.priceSource==='string'?b.priceSource:undefined});break;
            case "evidence-propose": r = await m.proposeEvidenceException(gate.admin, id, { rationale: String(b.rationale ?? ""), uncertainty: String(b.uncertainty ?? ""), priceSource: typeof b.priceSource === "string" ? b.priceSource : undefined, priceUsd: typeof b.priceUsd === "number" ? b.priceUsd : null }); break;
            case "auto-state": { const q = await import("@/lib/rewards/autoApproval.server"); const { _plan, ...st } = await q.readAutomation(); r = { ok: true, ...st }; break; }
            case "auto-config": { const q = await import("@/lib/rewards/autoApproval.server"); const n = (v: unknown) => (typeof v === "number" ? Math.floor(v) : undefined); r = await q.setAutoConfig(gate.admin, Object.fromEntries(Object.entries({ enabled: typeof b.enabled === "boolean" ? b.enabled : undefined, suspended: typeof b.suspended === "boolean" ? b.suspended : undefined, acceptanceConfirmed: typeof b.acceptanceConfirmed === "boolean" ? b.acceptanceConfirmed : undefined, dailyBudgetFlow: n(b.dailyBudgetFlow), perWalletDailyCap: n(b.perWalletDailyCap), enabledPrograms: Array.isArray(b.enabledPrograms) ? b.enabledPrograms.filter((x): x is string => typeof x === "string") : undefined }).filter(([, v]) => v !== undefined))); break; }
            case "auto-run": { if (gate.admin.role !== "super_admin") { r = { ok: false, error: "Super admin required." }; break; } const q = await import("@/lib/rewards/autoApproval.server"); r = await q.runAutoApproval(`manual:${gate.admin.email}`); break; }
            case "payout-queue": { const q = await import("@/lib/rewards/approvalQueue.server"); r = { ok: true, ...(await q.readApprovalQueue(gate.admin)) }; break; }
            case "payout-propose": { const q = await import("@/lib/rewards/approvalQueue.server"); r = await q.proposePayout(gate.admin, typeof b.userId === "string" ? b.userId : "", Math.floor(Number(b.points) || 0), typeof b.note === "string" ? b.note.slice(0, 500) : undefined); break; }
            case "payout-approve": case "payout-reject": { const q = await import("@/lib/rewards/approvalQueue.server"); r = await q.decidePayout(gate.admin, id, b.action === "payout-approve" ? "approve" : "reject", typeof b.note === "string" ? b.note.slice(0, 1000) : undefined); break; }
            case "payout-confirm": { const q = await import("@/lib/rewards/approvalQueue.server"); r = await q.confirmPayout(gate.admin, id, String(b.hash ?? "")); break; }
            case "evidence-approve": case "evidence-reject": r = await m.decideEvidenceException(gate.admin, id, b.action === "evidence-approve" ? "APPROVED" : "REJECTED", typeof b.note === "string" ? b.note.slice(0, 1000) : undefined); break;
            default: return jsonResponse({ error: "Unknown action" }, 400);
          }
          return jsonResponse(r, r.ok ? 200 : 409);
        } catch {
          return jsonResponse({ error: "Action failed safely; nothing was changed." }, 503);
        }
      },
    },
  },
});
