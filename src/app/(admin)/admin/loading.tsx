import { KpiGridSkeleton, TableSkeleton } from "@/components/admin/ui";

export default function AdminDashboardLoading() {
  return (
    <div className="space-y-6 pb-8" aria-busy="true" aria-label="Loading dashboard">
      {/* Header & quick actions skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 animate-pulse">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="h-7 w-56 bg-[#E5E7EB] rounded-lg" />
          <div className="h-4 w-80 max-w-full bg-[#F3F4F6] rounded-md" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-9 w-28 bg-[#E5E7EB] rounded-lg" />
          <div className="h-9 w-32 bg-[#F3F4F6] rounded-lg" />
          <div className="h-9 w-36 bg-[#F3F4F6] rounded-lg" />
        </div>
      </div>

      {/* Unified metric strip skeleton */}
      <KpiGridSkeleton count={4} />

      {/* Two-column Needs Attention & Recent Activity skeleton */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7">
          <TableSkeleton rows={5} cols={3} />
        </div>
        <div className="xl:col-span-5">
          <TableSkeleton rows={5} cols={2} />
        </div>
      </div>
    </div>
  );
}
