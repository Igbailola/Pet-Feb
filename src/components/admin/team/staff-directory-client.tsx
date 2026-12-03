"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PageHeader, EmptyState } from "@/components/admin/ui";
import { RowActionsMenu, type RowActionItem } from "@/components/admin/row-actions-menu";
import { Sheet } from "@/components/ui/sheet";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { ConfirmActionDialog } from "@/components/admin/confirm-action-dialog";
import { useToast } from "@/components/admin/toast";
import type { ActivityLogEntry } from "@/lib/activity-log";
import type {
  PendingStaffInvitationItem,
  StaffDirectoryMember,
  StaffRoleItem,
} from "@/lib/staff-queries";
import {
  resendStaffInvitationAction,
  revokeStaffInvitationAction,
  updateStaffAccessAction,
  updateStaffAccountStatusAction,
} from "@/app/actions/team";
import { InviteStaffDialog } from "./invite-staff-dialog";
import {
  InvitationStatusBadge,
  StaffAccountStatusBadge,
  formatStaffDateTime,
} from "./staff-badge";
import {
  Ban,
  Check,
  Copy,
  Edit2,
  Link2,
  Loader2,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
} from "lucide-react";

interface StaffDirectoryClientProps {
  staffMembers: StaffDirectoryMember[];
  invitations: PendingStaffInvitationItem[];
  roles: StaffRoleItem[];
  recentActivity: ActivityLogEntry[];
  viewerId: string;
  viewerIsSuperAdmin: boolean;
  canInvite: boolean;
  canManage: boolean;
  embedded?: boolean;
}

export function StaffDirectoryClient({
  staffMembers,
  invitations,
  roles,
  recentActivity,
  viewerId,
  viewerIsSuperAdmin,
  canInvite,
  canManage,
  embedded = false,
}: StaffDirectoryClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [tab, setTab] = useState<"staff" | "invitations">("staff");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [inviteOpen, setInviteOpen] = useState(false);

  const [drawerMember, setDrawerMember] = useState<StaffDirectoryMember | null>(null);
  const [editModalMember, setEditModalMember] = useState<StaffDirectoryMember | null>(null);
  const [editDept, setEditDept] = useState("");
  const [editRoleIds, setEditRoleIds] = useState<string[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  const [statusConfirm, setStatusConfirm] = useState<{
    member: StaffDirectoryMember;
    targetStatus: "active" | "suspended" | "deactivated";
  } | null>(null);

  const [revokeTarget, setRevokeTarget] = useState<PendingStaffInvitationItem | null>(null);
  const [resendingInviteId, setResendingInviteId] = useState<string | null>(null);
  const [resendPreview, setResendPreview] = useState<{
    fullName: string;
    email: string;
    url: string;
    message: string;
  } | null>(null);
  const [copiedPreview, setCopiedPreview] = useState(false);

  const departments = Array.from(
    new Set(staffMembers.map((m) => m.department).filter((d): d is string => Boolean(d)))
  ).sort();

  const filteredStaff = staffMembers.filter((m) => {
    if (statusFilter !== "all" && m.account_status !== statusFilter) return false;
    if (deptFilter !== "all" && (m.department || "") !== deptFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        (m.full_name || "").toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.department || "").toLowerCase().includes(q) ||
        m.roles.some((r) => r.name.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const filteredInvites = invitations.filter((inv) => {
    if (statusFilter !== "all" && inv.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        inv.full_name.toLowerCase().includes(q) ||
        inv.email.toLowerCase().includes(q) ||
        (inv.department || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openEditModal = (member: StaffDirectoryMember) => {
    setEditModalMember(member);
    setEditDept(member.department || "Operations");
    setEditRoleIds(member.roles.map((r) => r.id));
    setEditError(null);
  };

  const handleSaveQuickEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModalMember) return;
    setEditError(null);

    startTransition(async () => {
      const res = await updateStaffAccessAction({
        staffId: editModalMember.id,
        department: editDept,
        roleIds: editRoleIds,
        directPermissions: editModalMember.directPermissions,
      });

      if (res.error) {
        setEditError(res.error);
        return;
      }

      showToast(res.message || "Staff access updated.", "success");
      setEditModalMember(null);
      setDrawerMember(null);
      router.refresh();
    });
  };

  const handleConfirmStatusChange = async (reason?: string) => {
    if (!statusConfirm) return;
    startTransition(async () => {
      const res = await updateStaffAccountStatusAction({
        staffId: statusConfirm.member.id,
        status: statusConfirm.targetStatus,
        reason,
      });
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast(res.message || "Staff status updated.", "success");
      setStatusConfirm(null);
      setDrawerMember(null);
      router.refresh();
    });
  };

  const handleRevokeInvite = async () => {
    if (!revokeTarget) return;
    startTransition(async () => {
      const res = await revokeStaffInvitationAction(revokeTarget.id);
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast(res.message || "Invitation revoked.", "success");
      setRevokeTarget(null);
      router.refresh();
    });
  };

  const handleResendInvite = async (inv: PendingStaffInvitationItem) => {
    setResendingInviteId(inv.id);
    setCopiedPreview(false);
    try {
      const res = await resendStaffInvitationAction({ invitationId: inv.id });
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast(
        res.message || `Activation link refreshed for ${inv.email}.`,
        "success"
      );
      if (res.emailPreviewUrl) {
        setResendPreview({
          fullName: inv.full_name,
          email: inv.email,
          url: res.emailPreviewUrl,
          message:
            res.message ||
            "Email delivery is disabled in this environment — share this fresh single-use link securely.",
        });
      }
      router.refresh();
    } finally {
      setResendingInviteId(null);
    }
  };

  const handleCopyPreviewUrl = async () => {
    if (!resendPreview?.url) return;
    try {
      await navigator.clipboard.writeText(resendPreview.url);
      setCopiedPreview(true);
      setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      showToast("Copy failed — select and copy the URL manually.", "error");
    }
  };

  const memberRecentLogs = drawerMember
    ? recentActivity.filter((l) => l.user_id === drawerMember.id).slice(0, 8)
    : [];

  const assignableRoles = roles.filter(
    (r) => r.is_active && (!r.is_super_admin || viewerIsSuperAdmin)
  );

  return (
    <div className={embedded ? "space-y-6" : "space-y-6 pb-8"}>
      {!embedded && (
        <PageHeader
          title="Staff Directory & Invitations"
          description="Manage administrator accounts, assigned roles, departments, onboarding invitations, and access lifecycle."
          action={
            canInvite ? (
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="no-btn-slide inline-flex items-center gap-1.5 bg-[#47701E] text-white text-xs sm:text-sm font-semibold rounded-lg px-4 py-2 hover:bg-[#3B5E18] transition cursor-pointer"
              >
                <UserPlus size={15} /> Invite Staff Member
              </button>
            ) : undefined
          }
        />
      )}

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        {/* Top Tabs & Search */}
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab("staff");
                setStatusFilter("all");
              }}
              className={`no-btn-slide px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === "staff"
                  ? "bg-[#47701E] text-white"
                  : "bg-[#F9FAFB] text-[#4B5563] border border-[#E5E7EB] hover:text-black"
              }`}
            >
              Staff Members ({staffMembers.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("invitations");
                setStatusFilter("all");
              }}
              className={`no-btn-slide px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === "invitations"
                  ? "bg-[#47701E] text-white"
                  : "bg-[#F9FAFB] text-[#4B5563] border border-[#E5E7EB] hover:text-black"
              }`}
            >
              Invitations ({invitations.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search name, email, role…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 h-9 rounded-lg border border-[#D1D5DB] bg-white text-xs sm:text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
              />
            </div>

            {tab === "invitations" && (
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter invitations by status"
                className="h-9 rounded-lg border border-[#D1D5DB] bg-white pl-3 text-xs font-medium text-[#374151] cursor-pointer"
              >
                <option value="all">All statuses</option>
                <option value="pending">Pending</option>
                <option value="expired">Expired</option>
                <option value="accepted">Accepted</option>
                <option value="revoked">Revoked</option>
              </Select>
            )}

            {tab === "staff" && (
              <>
                <Select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#D1D5DB] bg-white pl-3 text-xs font-medium text-[#374151] cursor-pointer"
                >
                  <option value="all">All departments</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[#D1D5DB] bg-white pl-3 text-xs font-medium text-[#374151] cursor-pointer"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="deactivated">Deactivated</option>
                  <option value="invited">Invited</option>
                </Select>
              </>
            )}
          </div>
        </div>

        {/* Staff Directory Table */}
        {tab === "staff" ? (
          filteredStaff.length === 0 ? (
            <EmptyState embedded message="No staff accounts match your filter criteria." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
                    <th className="px-5 py-3">Administrator</th>
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3">Assigned Role(s)</th>
                    <th className="px-5 py-3">Last Login</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {filteredStaff.map((member) => {
                    const name = member.full_name || member.email.split("@")[0];
                    const initials = name
                      .split(" ")
                      .filter(Boolean)
                      .map((w) => w[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <tr
                        key={member.id}
                        onClick={() => setDrawerMember(member)}
                        className="hover:bg-[#F9FAFB] transition cursor-pointer"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-[#F1F7EA] text-[#23410C] font-bold text-[11px] flex items-center justify-center shrink-0">
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-black flex items-center gap-1.5">
                                <span className="truncate">{name}</span>
                                {member.id === viewerId && (
                                  <span className="text-[10px] font-medium bg-[#F3F4F6] text-[#6B7280] px-1.5 py-0.5 rounded">
                                    You
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-[#6B7280] truncate">{member.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-[#374151] whitespace-nowrap">
                          {member.department || "Unassigned"}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {member.isSuperAdmin ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F1F7EA] border border-[#D4E8BE] text-[#23410C] text-[11px] font-semibold">
                                <ShieldCheck size={11} /> Super Admin
                              </span>
                            ) : member.roles.length > 0 ? (
                              member.roles.map((r) => (
                                <span
                                  key={r.id}
                                  className="px-2 py-0.5 rounded-md bg-[#F3F4F6] text-[#374151] text-[11px] font-medium"
                                >
                                  {r.name}
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-[#6B7280]">
                                {member.effectivePermissions.length} capabilities (Legacy sections)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-[#6B7280] whitespace-nowrap text-xs">
                          {formatStaffDateTime(member.last_login_at)}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <StaffAccountStatusBadge status={member.account_status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : filteredInvites.length === 0 ? (
          <EmptyState embedded message="No staff invitations found." />
        ) : (
          <div className="overflow-visible">
            <table className="w-full text-left text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
                  <th className="px-5 py-3">Invitee</th>
                  <th className="px-5 py-3">Department &amp; Roles</th>
                  <th className="px-5 py-3">Invited By</th>
                  <th className="px-5 py-3">Expires</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {filteredInvites.map((inv, idx) => {
                  const inviteActions: RowActionItem[] =
                    canInvite && (inv.status === "pending" || inv.status === "expired")
                      ? [
                          {
                            type: "button",
                            label: inv.status === "expired" ? "Reissue Invite" : "Resend Invite",
                            icon:
                              resendingInviteId === inv.id ? (
                                <Loader2 size={13} className="animate-spin text-[#47701E]" />
                              ) : (
                                <RefreshCw size={13} className="text-[#47701E]" />
                              ),
                            tone: "primary",
                            disabled: resendingInviteId === inv.id || isPending,
                            onClick: () => handleResendInvite(inv),
                          },
                          ...(inv.status === "pending"
                            ? [
                                {
                                  type: "button" as const,
                                  label: "Revoke Invite",
                                  icon: <Ban size={13} />,
                                  tone: "danger" as const,
                                  disabled: resendingInviteId === inv.id || isPending,
                                  onClick: () => setRevokeTarget(inv),
                                },
                              ]
                            : []),
                        ]
                      : [];
                  return (
                  <tr key={inv.id} className="hover:bg-[#F9FAFB] transition">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-black">{inv.full_name}</p>
                      <p className="text-[11px] text-[#6B7280]">{inv.email}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-xs font-medium text-black">
                        {inv.department || "General"}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        {inv.roleNames.join(", ") || "Custom permissions"}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#4B5563]">
                      {inv.invited_by_name || "Administrator"}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#6B7280] whitespace-nowrap">
                      {formatStaffDateTime(inv.expires_at)}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <InvitationStatusBadge status={inv.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {inviteActions.length > 0 ? (
                        <RowActionsMenu
                          label={`Actions for ${inv.full_name}`}
                          items={inviteActions}
                          openUpward={
                            filteredInvites.length > 1 && idx >= filteredInvites.length - 1
                          }
                        />
                      ) : (
                        <span className="text-[11px] text-[#9CA3AF]">—</span>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Staff Member Quick-View Side Drawer */}
      <Sheet
        open={Boolean(drawerMember)}
        onClose={() => setDrawerMember(null)}
        title="Administrator Overview"
        subtitle={drawerMember?.email}
        fullViewHref={drawerMember ? `/admin/team/staff/${drawerMember.id}` : undefined}
        fullViewLabel="Open in full view"
        size="lg"
        footer={
          drawerMember && canManage ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {drawerMember.id !== viewerId &&
                  (!drawerMember.isSuperAdmin || viewerIsSuperAdmin) && (
                    <>
                      {drawerMember.account_status === "active" ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setStatusConfirm({
                                member: drawerMember,
                                targetStatus: "suspended",
                              })
                            }
                            className="no-btn-slide inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] hover:bg-[#FEF3C7] cursor-pointer"
                          >
                            <Ban size={13} /> Suspend
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatusConfirm({
                                member: drawerMember,
                                targetStatus: "deactivated",
                              })
                            }
                            className="no-btn-slide inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] hover:bg-[#FCE8E6] cursor-pointer"
                          >
                            <UserX size={13} /> Deactivate
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setStatusConfirm({
                              member: drawerMember,
                              targetStatus: "active",
                            })
                          }
                          className="no-btn-slide inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-[#F1F7EA] text-[#23410C] border border-[#D4E8BE] hover:bg-[#E2F0D3] cursor-pointer"
                        >
                          <UserCheck size={13} /> Reactivate
                        </button>
                      )}
                    </>
                  )}
              </div>

              {drawerMember.id !== viewerId &&
                (!drawerMember.isSuperAdmin || viewerIsSuperAdmin) && (
                  <button
                    type="button"
                    onClick={() => openEditModal(drawerMember)}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer"
                  >
                    <Edit2 size={13} /> Edit Roles &amp; Access
                  </button>
                )}
            </div>
          ) : undefined
        }
      >
        {drawerMember && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  className="text-base font-bold text-black"
                  style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                >
                  {drawerMember.full_name || drawerMember.email}
                </h3>
                <p className="text-xs text-[#6B7280] flex items-center gap-1.5 mt-0.5">
                  <Mail size={12} /> {drawerMember.email}
                </p>
              </div>
              <StaffAccountStatusBadge status={drawerMember.account_status} />
            </div>

            {drawerMember.status_reason && drawerMember.account_status !== "active" && (
              <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#7F1D1D]">
                <span className="font-semibold">Status Reason:</span> {drawerMember.status_reason}
              </div>
            )}

            {/* 3-Column Hairline Strip matching Drawer reference */}
            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E5E7EB] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Department</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {drawerMember.department || "Unassigned"}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Last Login</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {formatStaffDateTime(drawerMember.last_login_at)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Effective Capabilities</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {drawerMember.isSuperAdmin
                    ? "Full System Access"
                    : `${drawerMember.effectivePermissions.length} permissions`}
                </p>
              </div>
            </div>

            {/* Roles */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-black">Assigned Roles</h4>
                <Link
                  href={`/admin/team/staff/${drawerMember.id}`}
                  className="text-[11px] font-medium text-[#47701E] hover:underline"
                >
                  Inspect Full Permission Matrix
                </Link>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {drawerMember.isSuperAdmin && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F7EA] border border-[#D4E8BE] text-[#23410C] text-xs font-semibold">
                    <ShieldCheck size={12} /> Super Admin
                  </span>
                )}
                {drawerMember.roles.map((r) => (
                  <span
                    key={r.id}
                    className="px-2.5 py-1 rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] text-xs font-medium text-black"
                  >
                    {r.name}
                  </span>
                ))}
                {!drawerMember.isSuperAdmin && drawerMember.roles.length === 0 && (
                  <p className="text-xs text-[#6B7280]">
                    Operating via legacy sections: {drawerMember.legacySections.join(", ") || "None"}
                  </p>
                )}
              </div>
            </div>

            {/* Recent Activity */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-black">Recent Administrative Activity</h4>
              {memberRecentLogs.length === 0 ? (
                <p className="text-xs text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg p-3">
                  No recent activity entries recorded for this staff member.
                </p>
              ) : (
                <div className="divide-y divide-[#F3F4F6] border border-[#E5E7EB] rounded-xl overflow-hidden">
                  {memberRecentLogs.map((log) => (
                    <div key={log.id} className="px-3.5 py-2.5 text-xs flex justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-black truncate">
                          {log.action}: &ldquo;{log.entity_name}&rdquo;
                        </p>
                        <p className="text-[11px] text-[#6B7280]">
                          {log.section.replace(/_/g, " ")} ·{" "}
                          {formatStaffDateTime(log.created_at)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </Sheet>

      {/* Quick Role & Department Editor Dialog */}
      <Dialog
        open={Boolean(editModalMember)}
        onClose={() => setEditModalMember(null)}
        title={
          editModalMember
            ? `Edit Access · ${editModalMember.full_name || editModalMember.email}`
            : "Edit Access"
        }
        subtitle="Changes increment the account session version and write an immutable audit entry."
        size="lg"
        closeDisabled={isPending}
      >
        {editModalMember && (
          <form onSubmit={handleSaveQuickEdit} className="space-y-4">
            {editError && (
              <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B3261E]">
                {editError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-black mb-1">Department</label>
              <input
                type="text"
                required
                value={editDept}
                onChange={(e) => setEditDept(e.target.value)}
                className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-black mb-1.5">
                Assigned Role(s)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {assignableRoles.map((role) => {
                  const checked = editRoleIds.includes(role.id);
                  return (
                    <label
                      key={role.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs ${
                        checked
                          ? "border-[#47701E] bg-[#F1F7EA]"
                          : "border-[#E5E7EB] bg-white"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEditRoleIds((prev) =>
                            prev.includes(role.id)
                              ? prev.filter((id) => id !== role.id)
                              : [...prev, role.id]
                          )
                        }
                        className="mt-0.5 rounded border-[#D1D5DB] text-[#47701E]"
                      />
                      <div>
                        <p className="font-semibold text-black">{role.name}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          {role.permissions.length} permissions
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
              <button
                type="button"
                onClick={() => setEditModalMember(null)}
                disabled={isPending}
                className="no-btn-slide px-3.5 py-2 rounded-lg text-xs font-medium border border-[#D1D5DB] bg-white text-[#374151] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer disabled:opacity-50"
              >
                {isPending && <Loader2 size={13} className="animate-spin" />}
                Save Role Assignments
              </button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Invite Staff Dialog */}
      <InviteStaffDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        roles={roles}
        viewerIsSuperAdmin={viewerIsSuperAdmin}
      />

      {/* Account Status Confirmation Dialog */}
      <ConfirmActionDialog
        open={Boolean(statusConfirm)}
        onClose={() => setStatusConfirm(null)}
        title={
          statusConfirm?.targetStatus === "active"
            ? `Reactivate ${statusConfirm.member.full_name || statusConfirm.member.email}?`
            : statusConfirm?.targetStatus === "suspended"
            ? `Suspend ${statusConfirm?.member.full_name || statusConfirm?.member.email}?`
            : `Deactivate ${statusConfirm?.member.full_name || statusConfirm?.member.email}?`
        }
        description={
          statusConfirm?.targetStatus === "active"
            ? "Restores administrator dashboard sign-in using their assigned roles."
            : "Immediately blocks admin dashboard access, revokes active sessions, and preserves all historical KYC and activity audit records."
        }
        confirmLabel={
          statusConfirm?.targetStatus === "active"
            ? "Reactivate Account"
            : statusConfirm?.targetStatus === "suspended"
            ? "Suspend Account"
            : "Deactivate Account"
        }
        variant={
          statusConfirm?.targetStatus === "active"
            ? "primary"
            : statusConfirm?.targetStatus === "suspended"
            ? "warning"
            : "danger"
        }
        requireReason={statusConfirm?.targetStatus !== "active"}
        reasonLabel="Administrative Reason"
        loading={isPending}
        onConfirm={handleConfirmStatusChange}
      />

      {/* Revoke Invite Confirmation */}
      <ConfirmActionDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title={`Revoke invitation for ${revokeTarget?.full_name ?? ""}?`}
        description="The onboarding link will immediately become unusable."
        confirmLabel="Revoke Invitation"
        variant="danger"
        loading={isPending}
        onConfirm={handleRevokeInvite}
      />

      {/* Resend / Reissue Preview Link Dialog (Shown ONLY when Resend is unconfigured in local/dev) */}
      <Dialog
        open={Boolean(resendPreview)}
        onClose={() => setResendPreview(null)}
        title={`Fresh Invitation Link · ${resendPreview?.fullName ?? ""}`}
        subtitle={resendPreview?.email}
        size="md"
      >
        {resendPreview && (
          <div className="space-y-4">
            <p className="text-xs text-[#374151] leading-relaxed">
              {resendPreview.message}
            </p>
            <div className="rounded-xl border border-[#D2E8B5] bg-[#F4F9EC] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2F5212]">
                <Link2 size={14} />
                <span>Single-Use Staff Activation Link</span>
              </div>
              <p className="text-[11px] font-mono break-all text-[#1B1C1C] bg-white border border-[#E5E7EB] rounded-lg p-2.5">
                {resendPreview.url}
              </p>
              <button
                type="button"
                onClick={handleCopyPreviewUrl}
                className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer"
              >
                {copiedPreview ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedPreview ? "Copied Link" : "Copy Activation Link"}</span>
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setResendPreview(null)}
                className="no-btn-slide px-4 py-2 rounded-lg text-xs font-semibold border border-[#D1D5DB] text-[#374151] hover:bg-[#F9FAFB] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
