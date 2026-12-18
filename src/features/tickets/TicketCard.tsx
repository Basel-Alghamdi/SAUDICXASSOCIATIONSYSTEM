import Link from "next/link";
import { LabelBadge, formatDate } from "@/components/ui";
import { userLabel } from "./labels";
import { formatTicketNumber, type TicketStatus } from "./state";

export type TicketCardData = {
  id: string;
  number: number;
  title: string;
  status: TicketStatus;
  created_at: string;
  rejected_reason?: string | null;
  closed_reason?: string | null;
  requester_name?: string;
};

export function TicketCard({ t, showFriendly = true }: { t: TicketCardData; showFriendly?: boolean }) {
  const label = userLabel(t.status);
  return (
    <Link
      href={`/app/tickets/${t.id}`}
      className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-500 active:scale-[.99]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">
            <span className="ltr font-mono">{formatTicketNumber(t.number)}</span> · {formatDate(t.created_at)}
            {t.requester_name ? ` · ${t.requester_name}` : ""}
          </p>
          <h3 className="mt-1 truncate text-lg font-semibold">{t.title}</h3>
        </div>
        <LabelBadge label={label} />
      </div>
      {showFriendly && (
        <p className="mt-2 text-slate-600">
          {t.status === "rejected" && t.rejected_reason
            ? `لم يُعتمد: ${t.rejected_reason}`
            : t.status === "closed" && t.closed_reason
              ? `أُغلق: ${t.closed_reason}`
              : label.message}
        </p>
      )}
    </Link>
  );
}
