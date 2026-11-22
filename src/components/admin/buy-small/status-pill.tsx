export function BuySmallStatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const s = status.toLowerCase();
  const config =
    s === "approved" ||
    s === "active" ||
    s === "completed" ||
    s === "paid" ||
    s === "successful" ||
    s === "verified"
      ? {
          style: "bg-[#F1F7EA] text-[#23410C] border-[#D4E8BE]",
          dot: "bg-[#47701E]",
        }
      : s === "submitted" ||
        s === "under_review" ||
        s === "awaiting_initial_payment" ||
        s === "pending" ||
        s === "pending_payment" ||
        s === "due_today" ||
        s === "due_this_week"
      ? {
          style: "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]",
          dot: "bg-[#D97706]",
        }
      : s === "rejected" || s === "failed" || s === "payment_failed" || s === "overdue"
      ? {
          style: "bg-[#FEF2F2] text-[#B3261E] border-[#FECACA]",
          dot: "bg-[#DC2626]",
        }
      : {
          style: "bg-[#F9FAFB] text-[#4B5563] border-[#E5E7EB]",
          dot: "bg-[#9CA3AF]",
        };

  const display =
    label ??
    status
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${config.style}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dot}`}
        aria-hidden="true"
      />
      <span>{display}</span>
    </span>
  );
}
