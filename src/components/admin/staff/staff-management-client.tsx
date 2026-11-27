"use client";

import { useState } from "react";
import Link from "next/link";
import type { TeamManagementBundle } from "@/lib/staff-queries";
import { StaffDirectoryClient } from "@/components/admin/team/staff-directory-client";
import { RolesPermissionsClient } from "@/components/admin/team/roles-permissions-client";
import { InviteStaffDialog } from "@/components/admin/team/invite-staff-dialog";
import {
  Activity,
  Clock,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";

interface StaffManagementClientProps {
  bundle: TeamManagementBundle;
  viewerId: string;
  viewerIsSuperAdmin: boolean;
}

export function StaffManagementClient({
  bundle,
  viewerId,
  viewerIsSuperAdmin,
}: StaffManagementClientProps) {
  const [section, setSection] = useState<"directory" | "roles">("directory");
  const [inviteOpen, setInviteOpen] = useState(false);

  const activeCount = bundle.staffMembers.filter((m) => m.account_status === "active").length;
  const suspendedOrDeactivatedCount = bundle.staffMembers.filter(
    (m) => m.account_status === "suspended" || m.account_status === "deactivated"
  ).length;
  const pendingInvitesCount = bundle.invitations.filter((i) => i.status === "pending").length;

  return (
    <div className="space-y-6 pb-10">
      {/* Header Banner */}
      <section className="bg-white border border-[#D9D9D9] rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-xl sm:text-2xl font-bold text-black tracking-tight"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Staff Management
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#E8F3DA] text-[#2F5212] border border-[#D2E8B5]">
              <ShieldCheck size={12} aria-hidden="true" />
              Super Admin Only
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#5C5C5C]">
            Invite new administrators, assign approved roles, review account status, and manage
            staff access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/admin/activity"
            className="no-btn-slide inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-lg border border-[#D9D9D9] bg-white text-xs sm:text-sm font-semibold text-[#333333] hover:bg-[#F8F8F8] hover:text-black transition"
          >
            <Activity size={15} aria-hidden="true" />
            <span>Audit Log</span>
          </Link>
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="no-btn-slide inline-flex items-center gap-1.5 bg-[#47701E] text-white text-xs sm:text-sm font-semibold rounded-lg px-4 py-2.5 min-h-[40px] hover:bg-[#3B5E18] transition cursor-pointer"
          >
            <UserPlus size={15} aria-hidden="true" />
            <span>Invite Staff Member</span>
          </button>
        </div>
      </section>

      {bundle.schemaPending && (
        <div className="rounded-xl border border-[#FBE29A] bg-[#FDF0CC] px-4 py-3 text-xs text-[#8A5A00] flex items-center gap-2.5">
          <ShieldAlert size={16} className="shrink-0" aria-hidden="true" />
          <span>{bundle.schemaMessage}</span>
        </div>
      )}

      {/* 4-Column Summary Strip */}
      <section aria-label="Staff summary metrics">
        <div className="bg-white border border-[#D9D9D9] rounded-xl overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E5E7EB]">
            <div className="p-5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#5C5C5C]">Active Staff</span>
                <UserCheck size={15} className="text-[#47701E]" aria-hidden="true" />
              </div>
              <p
                className="text-2xl font-bold text-black tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {activeCount}
              </p>
              <p className="text-xs text-[#5C5C5C]">
                {bundle.staffMembers.length} total staff accounts
              </p>
            </div>

            <div className="p-5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#5C5C5C]">Pending Invitations</span>
                <Clock size={15} className="text-[#47701E]" aria-hidden="true" />
              </div>
              <p
                className="text-2xl font-bold text-black tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {pendingInvitesCount}
              </p>
              <p className="text-xs text-[#5C5C5C]">Awaiting password activation</p>
            </div>

            <div className="p-5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#5C5C5C]">
                  Suspended / Deactivated
                </span>
                <Users size={15} className="text-[#5C5C5C]" aria-hidden="true" />
              </div>
              <p
                className="text-2xl font-bold text-black tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {suspendedOrDeactivatedCount}
              </p>
              <p className="text-xs text-[#5C5C5C]">Restricted or archived accounts</p>
            </div>

            <div className="p-5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#5C5C5C]">Approved Roles</span>
                <Shield size={15} className="text-[#47701E]" aria-hidden="true" />
              </div>
              <p
                className="text-2xl font-bold text-black tabular-nums"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                {bundle.roles.length}
              </p>
              <p className="text-xs text-[#5C5C5C]">Least-privilege role templates</p>
            </div>
          </div>
        </div>
      </section>

      {/* Workspace Mode Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSection("directory")}
          className={`no-btn-slide inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
            section === "directory"
              ? "bg-[#47701E] text-white"
              : "bg-white text-[#333333] border border-[#D9D9D9] hover:text-black"
          }`}
        >
          <Users size={15} aria-hidden="true" />
          <span>Staff Directory &amp; Invitations</span>
        </button>

        <button
          type="button"
          onClick={() => setSection("roles")}
          className={`no-btn-slide inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
            section === "roles"
              ? "bg-[#47701E] text-white"
              : "bg-white text-[#333333] border border-[#D9D9D9] hover:text-black"
          }`}
        >
          <Shield size={15} aria-hidden="true" />
          <span>Roles &amp; Permissions ({bundle.roles.length})</span>
        </button>
      </div>

      {/* Embedded Management Workspace */}
      {section === "directory" ? (
        <StaffDirectoryClient
          staffMembers={bundle.staffMembers}
          invitations={bundle.invitations}
          roles={bundle.roles}
          recentActivity={bundle.recentActivity}
          viewerId={viewerId}
          viewerIsSuperAdmin={viewerIsSuperAdmin}
          canInvite={viewerIsSuperAdmin}
          canManage={viewerIsSuperAdmin}
          embedded
        />
      ) : (
        <RolesPermissionsClient
          roles={bundle.roles}
          canManageRoles={viewerIsSuperAdmin}
          viewerIsSuperAdmin={viewerIsSuperAdmin}
          embedded
        />
      )}

      <InviteStaffDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        roles={bundle.roles}
        viewerIsSuperAdmin={viewerIsSuperAdmin}
      />
    </div>
  );
}
