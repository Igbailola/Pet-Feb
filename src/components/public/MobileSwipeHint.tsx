import { ArrowRight } from "lucide-react";

interface MobileSwipeHintProps {
  /** Number of cards in the swipeable rail */
  count?: number;
  /** Label describing the items, e.g. "products", "projects", "programmes" */
  label?: string;
  /** Surface tone for accessible contrast */
  tone?: "light" | "dark";
}

/**
 * Subtle mobile-only (< 640px) swipe affordance shown above horizontal card rails.
 * Completely hidden on tablet, laptop, and desktop (sm:hidden).
 */
export function MobileSwipeHint({
  count,
  label = "cards",
  tone = "light",
}: MobileSwipeHintProps) {
  const isDark = tone === "dark";

  return (
    <div
      className={`sm:hidden flex items-center justify-between gap-2 text-[12px] font-heading font-semibold ${
        isDark ? "text-[#C3E49E]" : "text-[#3F6B1A]"
      }`}
      aria-hidden="true"
    >
      <span className="inline-flex items-center gap-1.5">
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            isDark ? "bg-[#F5B82E]" : "bg-[#7BB042]"
          }`}
        />
        <span>
          Swipe to explore{typeof count === "number" ? ` (${count} ${label})` : ""}
        </span>
      </span>
      <ArrowRight className="w-3.5 h-3.5 mobile-swipe-nudge shrink-0" />
    </div>
  );
}
