"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import { ConfirmActionDialog } from "@/components/admin/confirm-action-dialog";
import { useToast } from "@/components/admin/toast";
import type { ActivityLogEntry } from "@/lib/activity-log";
import type { StaffDirectoryMember, StaffRoleItem } from "@/lib/staff-queries";
import {
  updateStaffAccessAction,
  updateStaffAccountStatusAction,
} from "@/app/actions/team";
import {
  ACTIVE_PERMISSION_CATALOG,
  PERMISSION_RESOURCES,
  type PermissionResource,
} from "@/services/staff/permissions";
import { StaffAccountStatusBadge, formatStaffDateTime } from "./staff-badge";
import { ArrowLeft, Ban, Loader2, Save, ShieldCheck, UserCheck, UserX } from "lucide-react";

interface StaffDetailClientProps {
  member: StaffDirectoryMember;
  roles: StaffRoleItem[];
  memberActivity: ActivityLogEntry[];
  viewerId: string;
  viewerIsSuperAdmin: boolean;
  canManage: boolean;
}

export function StaffDetailClient({
  member,
  roles,
  memberActivity,
  viewerId,
  viewerIsSuperAdmin,
  canManage,
}: StaffDetailClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [department, setDepartment] = useState(member.department || "Operations");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>(
    member.roles.map((r) => r.id)
  );
  const [directPerms, setDirectPerms] = useState<string[]>([...member.directPermissions]);
  const [statusDialog, setStatusDialog] = useState<
    "active" | "suspended" | "deactivated" | null
  >(null);

  const isSelf = member.id === viewerId;
  const lockedByPrivilege = !canManage || isSelf || (member.isSuperAdmin && !viewerIsSuperAdmin);

  const assignableRoles = roles.filter(
    (r) => r.is_active && (!r.is_super_admin || viewerIsSuperAdmin)
  );

  const roleImpliedPerms = new Set<string>();
  for (const rid of selectedRoleIds) {
    const found = roles.find((r) => r.id === rid);
    if (found) {
      for (const perm of found.permissions) roleImpliedPerms.add(perm);
    }
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateStaffAccessAction({
        staffId: member.id,
        department,
        roleIds: selectedRoleIds,
        directPermissions: directPerms,
      });
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast(res.message || "Staff profile updated.", "success");
      router.refresh();
    });
  };

  const handleStatusConfirm = async (reason?: string) => {
    if (!statusDialog) return;
    startTransition(async () => {
      const res = await updateStaffAccountStatusAction({
        staffId: member.id,
        status: statusDialog,
        reason,
      });
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast(res.message || "Staff status updated.", "success");
      setStatusDialog(null);
      router.refresh();
    });
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <Link
          href="/admin/team/staff"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] hover:text-black"
        >
          <ArrowLeft size={14} /> Back to All Staff
        </Link>
      </div>

      <PageHeader
        title={member.full_name || member.email}
        description={`${member.email} · ${member.department || "Unassigned Department"}`}
        action={
          !lockedByPrivilege ? (
            <div className="flex flex-wrap items-center gap-2">
              {member.account_status === "active" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setStatusDialog("suspended")}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] cursor-pointer"
                  >
                    <Ban size={13} /> Suspend
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusDialog("deactivated")}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] cursor-pointer"
                  >
                    <UserX size={13} /> Deactivate
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setStatusDialog("active")}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#F1F7EA] text-[#23410C] border border-[#D4E8BE] cursor-pointer"
                >
                  <UserCheck size={13} /> Reactivate
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      {isSelf && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
          Self-protection enabled: you cannot alter your own roles, permissions, or account status.
        </div>
      )}

      {/* Account Lifecycle & Attribution Metadata Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E7EB] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E5E7EB]">
        <div className="p-4">
          <p className="text-[11px] text-[#6B7280]">Account Status</p>
          <div className="mt-1">
            <StaffAccountStatusBadge status={member.account_status} />
          </div>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-[#6B7280]">Activated At</p>
          <p className="text-xs font-semibold text-black mt-1">
            {formatStaffDateTime(member.activated_at || member.created_at)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-[#6B7280]">Last Sign-in</p>
          <p className="text-xs font-semibold text-black mt-1">
            {formatStaffDateTime(member.last_login_at)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-[#6B7280]">Last Activity</p>
          <p className="text-xs font-semibold text-black mt-1">
            {formatStaffDateTime(member.last_activity_at)}
          </p>
        </div>
      </div>

      {/* Access Configuration Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-[#E5E7EB] p-5 sm:p-6 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-black mb-1">Department</label>
            <input
              type="text"
              disabled={lockedByPrivilege}
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black disabled:bg-[#F9FAFB]"
            />
          </div>
          <div className="flex items-end">
            {member.isSuperAdmin && (
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F1F7EA] border border-[#D4E8BE] text-xs font-semibold text-[#23410C]">
                <ShieldCheck size={14} /> Protected Super Admin Privileges Active
              </div>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-black mb-2.5">
            Assigned Roles
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {assignableRoles.map((role) => {
              const checked = selectedRoleIds.includes(role.id);
              return (
                <label
                  key={role.id}
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs ${
                    checked ? "border-[#47701E] bg-[#F1F7EA]" : "border-[#E5E7EB] bg-white"
                  } ${lockedByPrivilege ? "opacity-70 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <input
                    type="checkbox"
                    disabled={lockedByPrivilege}
                    checked={checked}
                    onChange={() =>
                      setSelectedRoleIds((prev) =>
                        prev.includes(role.id)
                          ? prev.filter((id) => id !== role.id)
                          : [...prev, role.id]
                      )
                    }
                    className="mt-0.5 rounded border-[#D1D5DB] text-[#47701E]"
                  />
                  <div>
                    <p className="font-semibold text-black">{role.name}</p>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">
                      {role.department} · {role.permissions.length} perms
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-black mb-1">
            Direct Permission Overrides
          </h3>
          <p className="text-xs text-[#6B7280] mb-3">
            Permissions already included by assigned roles are locked checked below. You may grant
            targeted additive permissions here.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {PERMISSION_RESOURCES.map((resource: PermissionResource) => {
              const perms = ACTIVE_PERMISSION_CATALOG.filter((p) => p.resource === resource);
              return (
                <div
                  key={resource}
                  className="rounded-xl border border-[#E5E7EB] p-3 bg-[#F9FAFB]/60 space-y-1.5"
                >
                  <p className="text-[11px] font-bold uppercase tracking-wide text-black border-b border-[#E5E7EB] pb-1">
                    {resource.replace(/_/g, " ")}
                  </p>
                  {perms.map((p) => {
                    const viaRole = roleImpliedPerms.has(p.key);
                    const checked = viaRole || directPerms.includes(p.key);
                    return (
                      <label
                        key={p.key}
                        className={`flex items-center gap-2 text-xs ${
                          lockedByPrivilege || viaRole ? "opacity-75" : "cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={lockedByPrivilege || viaRole}
                          onChange={() =>
                            setDirectPerms((prev) =>
                              prev.includes(p.key)
                                ? prev.filter((k) => k !== p.key)
                                : [...prev, p.key]
                            )
                          }
                          className="rounded border-[#D1D5DB] text-[#47701E]"
                        />
                        <span className="text-[#374151]">
                          {p.actionLabel}
                          {viaRole && (
                            <span className="ml-1 text-[10px] text-[#47701E]">(role)</span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {!lockedByPrivilege && (
          <div className="flex justify-end pt-3 border-t border-[#E5E7EB]">
            <button
              type="submit"
              disabled={isPending}
              className="no-btn-slide inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] disabled:opacity-50 cursor-pointer"
            >
              {isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save Staff Access Profile
            </button>
          </div>
        )}
      </form>

      {/* Historical Activity Trail (always preserved even if suspended/deactivated) */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <div>
            <h3
              className="text-sm font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Staff Accountability History
            </h3>
            <p className="text-xs text-[#6B7280]">
              Append-only record of actions performed by {member.full_name || member.email}.
            </p>
          </div>
          <Link
            href="/admin/activity"
            className="text-xs font-medium text-[#47701E] hover:underline"
          >
            View all logs
          </Link>
        </div>

        {memberActivity.length === 0 ? (
          <div className="p-6 text-xs text-[#6B7280]">No activity records recorded yet.</div>
        ) : (
          <div className="divide-y divide-[#F3F4F6]">
            {memberActivity.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-black">{log.action}</span>{" "}
                  <span className="text-[#4B5563]">&ldquo;{log.entity_name}&rdquo;</span>
                </div>
                <span className="text-[#6B7280] shrink-0">
                  {formatStaffDateTime(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmActionDialog
        open={Boolean(statusDialog)}
        onClose={() => setStatusDialog(null)}
        title={
          statusDialog === "active"
            ? `Reactivate ${member.full_name || member.email}?`
            : statusDialog === "suspended"
            ? `Suspend ${member.full_name || member.email}?`
            : `Deactivate ${member.full_name || member.email}?`
        }
        description="Updates account status, rotates session version, and preserves all historical audit and KYC attribution records."
        confirmLabel={
          statusDialog === "active"
            ? "Reactivate"
            : statusDialog === "suspended"
            ? "Suspend"
            : "Deactivate"
        }
        variant={
          statusDialog === "active"
            ? "primary"
            : statusDialog === "suspended"
            ? "warning"
            : "danger"
        }
        requireReason={statusDialog !== "active"}
        loading={isPending}
        onConfirm={handleStatusConfirm}
      />
    </div>
  );
}
