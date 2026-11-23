"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/ui";
import type { TeamManagementBundle } from "@/lib/staff-queries";
import { InviteStaffDialog } from "./invite-staff-dialog";
import { formatStaffDateTime } from "./staff-badge";
import {
  Activity,
  ArrowRight,
  Clock,
  Inbox,
  Shield,
  ShieldAlert,
  UserPlus,
  Users,
} from "lucide-react";

const RESPONSIBILITY_DOMAINS = [
  {
    area: "Content & Website (CMS)",
    permissions: ["cms.view", "cms.edit", "cms.publish"],
  },
  {
    area: "Products & Inventory",
    permissions: ["products.create", "products.edit", "inventory.update", "inventory.manage"],
  },
  {
    area: "Customer Verifications (KYC)",
    permissions: ["verifications.review", "verifications.approve", "verifications.reject"],
  },
  {
    area: "Buy Small Financing",
    permissions: ["buy_small.view", "buy_small.review", "buy_small.approve", "buy_small.manage"],
  },
  {
    area: "Banners & Promotions",
    permissions: ["banners.view", "banners.create", "banners.edit", "banners.publish"],
  },
  {
    area: "Blog & Publishing",
    permissions: ["blog.create", "blog.edit", "blog.publish"],
  },
  {
    area: "Projects & Training",
    permissions: ["projects.create", "projects.edit", "projects.publish", "training.manage"],
  },
  {
    area: "Team & Governance",
    permissions: ["team.invite", "team.manage", "team.requests.review", "team.roles.manage"],
  },
];

interface TeamOverviewClientProps {
  bundle: TeamManagementBundle;
  viewerIsSuperAdmin: boolean;
  canInvite: boolean;
}

export function TeamOverviewClient({
  bundle,
  viewerIsSuperAdmin,
  canInvite,
}: TeamOverviewClientProps) {
  const [inviteOpen, setInviteOpen] = useState(false);

  const activeStaff = bundle.staffMembers.filter((m) => m.account_status === "active");
  const inactiveStaffCount = bundle.staffMembers.length - activeStaff.length;
  const pendingRequestsCount = bundle.accessRequests.filter((r) => r.status === "pending").length;
  const pendingInvitesCount = bundle.invitations.filter((i) => i.status === "pending").length;

  return (
    <div className="space-y-6 pb-8">
      <PageHeader
        title="Team & Permissions Overview"
        description="Central visibility across administrators, departmental ownership, pending onboarding requests, and governance accountability."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canInvite && (
              <button
                type="button"
                onClick={() => setInviteOpen(true)}
                className="no-btn-slide inline-flex items-center gap-1.5 bg-[#47701E] text-white text-xs sm:text-sm font-semibold rounded-lg px-4 py-2 hover:bg-[#3B5E18] cursor-pointer"
              >
                <UserPlus size={15} /> Invite Staff Member
              </button>
            )}
          </div>
        }
      />

      {bundle.schemaPending && (
        <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] flex items-center gap-2.5">
          <ShieldAlert size={16} className="shrink-0 text-[#D97706]" />
          <span>{bundle.schemaMessage}</span>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          href="/admin/team/staff"
          className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#D1D5DB] transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280]">Active Administrators</span>
            <Users size={16} className="text-[#47701E]" />
          </div>
          <p
            className="text-2xl font-bold text-black mt-2"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            {activeStaff.length}
          </p>
          <p className="text-[11px] text-[#6B7280] mt-1">
            {inactiveStaffCount} suspended or deactivated
          </p>
        </Link>

        {viewerIsSuperAdmin ? (
          <Link
            href="/admin/team/requests"
            className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#D1D5DB] transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#6B7280]">Pending Access Requests</span>
              <Inbox size={16} className="text-[#D97706]" />
            </div>
            <p
              className="text-2xl font-bold text-black mt-2"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {pendingRequestsCount}
            </p>
            <p className="text-[11px] text-[#6B7280] mt-1">Awaiting Super Admin decision</p>
          </Link>
        ) : (
          <div className="bg-[#F9FAFB] rounded-xl border border-[#E5E7EB] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#6B7280]">Access Requests</span>
              <Inbox size={16} className="text-[#9CA3AF]" />
            </div>
            <p
              className="text-sm font-semibold text-[#374151] mt-2"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Super Admin Only
            </p>
            <p className="text-[11px] text-[#6B7280] mt-1">
              Onboarding request review is restricted to Super Admin accounts
            </p>
          </div>
        )}

        <Link
          href="/admin/team/staff"
          className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#D1D5DB] transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280]">Pending Invitations</span>
            <Clock size={16} className="text-[#47701E]" />
          </div>
          <p
            className="text-2xl font-bold text-black mt-2"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            {pendingInvitesCount}
          </p>
          <p className="text-[11px] text-[#6B7280] mt-1">Awaiting staff password activation</p>
        </Link>

        <Link
          href="/admin/team/roles"
          className="bg-white rounded-xl border border-[#E5E7EB] p-5 hover:border-[#D1D5DB] transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#6B7280]">Configurable Roles</span>
            <Shield size={16} className="text-[#47701E]" />
          </div>
          <p
            className="text-2xl font-bold text-black mt-2"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            {bundle.roles.length}
          </p>
          <p className="text-[11px] text-[#6B7280] mt-1">Granular permission templates</p>
        </Link>
      </div>

      {/* Ownership & Responsibility Matrix */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-sm sm:text-base font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Area Ownership &amp; Responsibility Matrix
            </h2>
            <p className="text-xs text-[#6B7280]">
              Live map of active administrators authorised to manage each operational domain.
            </p>
          </div>
          <Link
            href="/admin/team/roles"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#47701E] hover:underline"
          >
            Configure Role Matrix <ArrowRight size={13} />
          </Link>
        </div>

        <div className="divide-y divide-[#F3F4F6]">
          {RESPONSIBILITY_DOMAINS.map((domain) => {
            const owners = activeStaff.filter(
              (m) =>
                m.isSuperAdmin ||
                domain.permissions.some((perm) => m.effectivePermissions.includes(perm))
            );
            return (
              <div
                key={domain.area}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span className="text-xs font-semibold text-black">{domain.area}</span>
                <div className="flex flex-wrap gap-1.5">
                  {owners.length === 0 ? (
                    <span className="text-[11px] text-[#B3261E] bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 rounded-full">
                      No active assignee
                    </span>
                  ) : (
                    owners.map((owner) => (
                      <Link
                        key={owner.id}
                        href={`/admin/team/staff/${owner.id}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F9FAFB] border border-[#E5E7EB] text-black hover:border-[#47701E] transition"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#47701E]" />
                        {owner.full_name || owner.email}
                      </Link>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Accountability Events */}
      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity size={16} className="text-[#47701E]" />
            <h2
              className="text-sm sm:text-base font-bold text-black"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              Recent Administrative Activity
            </h2>
          </div>
          <Link
            href="/admin/activity"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#47701E] hover:underline"
          >
            Full Audit Log <ArrowRight size={13} />
          </Link>
        </div>

        {bundle.recentActivity.length === 0 ? (
          <div className="p-6 text-xs text-[#6B7280]">No activity records found yet.</div>
        ) : (
          <div className="divide-y divide-[#F3F4F6]">
            {bundle.recentActivity.slice(0, 8).map((log) => {
              const actor =
                log.actor_name_snapshot ||
                log.profiles?.full_name ||
                log.actor_email_snapshot ||
                log.profiles?.email ||
                "Staff member";
              return (
                <div
                  key={log.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div>
                    <span className="font-semibold text-black">{actor}</span>{" "}
                    <span className="text-[#4B5563]">{log.action}</span>{" "}
                    <span className="font-medium text-black">&ldquo;{log.entity_name}&rdquo;</span>
                  </div>
                  <span className="text-[11px] text-[#6B7280] shrink-0">
                    {formatStaffDateTime(log.created_at)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <InviteStaffDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        roles={bundle.roles}
        viewerIsSuperAdmin={viewerIsSuperAdmin}
      />
    </div>
  );
}
