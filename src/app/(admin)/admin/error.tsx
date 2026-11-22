"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/admin/ui";

export default function AdminDashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Admin dashboard route error:", error);
  }, [error]);

  return (
    <div className="py-10">
      <ErrorState
        title="Unable to load this operations view"
        message="We encountered a temporary problem loading live records for this page. Your changes and sessions are safe — try again or return to the dashboard overview."
        onRetry={reset}
        retryLabel="Retry loading"
      />
    </div>
  );
}
