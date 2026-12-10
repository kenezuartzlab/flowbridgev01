import { Megaphone } from "lucide-react";
import { useAppConfig } from "@/lib/config/appConfig";

/** Optional site-wide Ops notice, separate from per-feature disabled screens. */
export function MaintenanceNotice() {
  const { flags } = useAppConfig();
  const notice = flags.maintenanceNotice.trim();
  if (!notice) return null;
  return (
    <aside role="status" className="relative z-[70] border-b border-primary/20 bg-primary/8 px-3 py-2.5 text-foreground">
      <div className="mx-auto flex max-w-3xl items-start gap-2.5">
        <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="font-mono text-[9px] font-black uppercase tracking-[0.12em] text-primary">FlowBridge notice</p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-xs leading-relaxed">{notice}</p>
        </div>
      </div>
    </aside>
  );
}
