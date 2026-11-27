import { KpiGridSkeleton, TableSkeleton } from "@/components/admin/ui";

export default function AdminTransactionsLoading() {
  return (
    <div className="space-y-6 pb-10">
      <div className="space-y-2 animate-pulse">
        <div className="h-3 w-40 bg-[#E5E7EB] rounded" />
        <div className="h-7 w-64 bg-[#E5E7EB] rounded" />
        <div className="h-4 w-80 bg-[#F2F2F2] rounded" />
      </div>

      <KpiGridSkeleton count={4} />
      <KpiGridSkeleton count={3} />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-[#D9D9D9] rounded-xl p-6 h-72 animate-pulse">
          <div className="h-5 w-48 bg-[#F2F2F2] rounded mb-3" />
          <div className="h-44 bg-[#F8F8F8] rounded-lg mt-4" />
        </div>
        <div className="xl:col-span-5 bg-white border border-[#D9D9D9] rounded-xl p-6 h-72 animate-pulse">
          <div className="h-5 w-48 bg-[#F2F2F2] rounded mb-3" />
          <div className="h-44 bg-[#F8F8F8] rounded-lg mt-4" />
        </div>
      </div>

      <TableSkeleton rows={5} cols={6} />
    </div>
  );
}
