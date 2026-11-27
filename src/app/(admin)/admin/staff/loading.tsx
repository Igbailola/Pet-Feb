import { KpiGridSkeleton, TableSkeleton } from "@/components/admin/ui";

export default function AdminStaffManagementLoading() {
  return (
    <div className="space-y-6 pb-10">
      <div className="space-y-2 animate-pulse">
        <div className="h-3 w-40 bg-[#E5E7EB] rounded" />
        <div className="h-7 w-64 bg-[#E5E7EB] rounded" />
        <div className="h-4 w-80 bg-[#F2F2F2] rounded" />
      </div>

      <KpiGridSkeleton count={3} />
      <TableSkeleton rows={5} cols={5} />
    </div>
  );
}
