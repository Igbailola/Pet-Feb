"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageHeader, EmptyState } from "@/components/admin/ui";
import { RowActionsMenu, type RowActionItem } from "@/components/admin/row-actions-menu";
import { Dialog } from "@/components/ui/dialog";
import { Sheet } from "@/components/ui/sheet";
import { ConfirmActionDialog } from "@/components/admin/confirm-action-dialog";
import { useToast } from "@/components/admin/toast";
import { deleteStaffRoleAction, upsertStaffRoleAction } from "@/app/actions/team";
import type { StaffRoleItem } from "@/lib/staff-queries";
import {
  ACTIVE_PERMISSION_CATALOG,
  PERMISSION_RESOURCES,
  type PermissionResource,
} from "@/services/staff/permissions";
import {
  CheckSquare,
  Edit2,
  Loader2,
  Lock,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";

const RESOURCE_LABELS: Record<PermissionResource, string> = {
  dashboard: "Dashboard",
  products: "Products Catalog",
  inventory: "Inventory & Stock",
  orders: "Orders",
  buy_small: "Buy Small Financing",
  verifications: "Customer KYC Verifications",
  banners: "Banners & Promotions",
  blog: "Blog & Journal",
  projects: "Projects Showcase",
  training: "Technical Training",
  testimonials: "Testimonials",
  cms: "Website Content (CMS)",
  support: "Support & Installations",
  team: "Team & Role Management",
  activity_logs: "Audit & Activity Logs",
  settings: "System Settings",
  reports: "Executive Reports",
};

interface RolesPermissionsClientProps {
  roles: StaffRoleItem[];
  canManageRoles: boolean;
  viewerIsSuperAdmin: boolean;
  embedded?: boolean;
}

export function RolesPermissionsClient({
  roles,
  canManageRoles,
  viewerIsSuperAdmin,
  embedded = false,
}: RolesPermissionsClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [search, setSearch] = useState("");
  const [drawerRole, setDrawerRole] = useState<StaffRoleItem | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<StaffRoleItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffRoleItem | null>(null);

  const [name, setName] = useState("");
  const [department, setDepartment] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = () => {
    setEditingRole(null);
    setName("");
    setDepartment("Operations");
    setDescription("");
    setIsActive(true);
    setSelectedPerms(["dashboard.view", "activity_logs.view"]);
    setFormError(null);
    setEditorOpen(true);
  };

  const openEditModal = (role: StaffRoleItem) => {
    setDrawerRole(null);
    setEditingRole(role);
    setName(role.name);
    setDepartment(role.department || "Operations");
    setDescription(role.description || "");
    setIsActive(role.is_active);
    setSelectedPerms(
      role.permissions.filter((p) =>
        ACTIVE_PERMISSION_CATALOG.some((c) => c.key === p)
      )
    );
    setFormError(null);
    setEditorOpen(true);
  };

  const togglePerm = (key: string) => {
    if (editingRole?.is_super_admin) return;
    setSelectedPerms((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const toggleGroup = (resource: PermissionResource) => {
    if (editingRole?.is_super_admin) return;
    const keys = ACTIVE_PERMISSION_CATALOG.filter((p) => p.resource === resource).map((p) => p.key);
    const allChecked = keys.every((k) => selectedPerms.includes(k));
    setSelectedPerms((prev) =>
      allChecked
        ? prev.filter((p) => !keys.includes(p as (typeof keys)[number]))
        : Array.from(new Set([...prev, ...keys]))
    );
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    startTransition(async () => {
      const res = await upsertStaffRoleAction({
        id: editingRole?.id,
        name,
        department,
        description,
        isActive,
        permissions: selectedPerms,
      });

      if (res.error) {
        setFormError(res.error);
        return;
      }

      showToast(res.message || "Role saved.", "success");
      setEditorOpen(false);
      router.refresh();
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    startTransition(async () => {
      const res = await deleteStaffRoleAction(deleteTarget.id);
      if (res.error) {
        showToast(res.error, "error");
        return;
      }
      showToast(res.message || "Role deleted.", "success");
      setDeleteTarget(null);
      setDrawerRole(null);
      router.refresh();
    });
  };

  const filtered = roles.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      r.name.toLowerCase().includes(q) ||
      (r.department || "").toLowerCase().includes(q) ||
      (r.description || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className={embedded ? "space-y-6" : "space-y-6 pb-8"}>
      {!embedded && (
        <PageHeader
          title="Roles & Permissions Matrix"
          description="Configure named role templates with resource-level least-privilege boundaries."
          action={
            canManageRoles ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="no-btn-slide inline-flex items-center gap-1.5 bg-[#47701E] text-white text-xs sm:text-sm font-semibold rounded-lg px-4 py-2 hover:bg-[#3B5E18] transition cursor-pointer"
              >
                <Plus size={15} /> Create Role
              </button>
            ) : undefined
          }
        />
      )}

      <div className="bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter roles by name or department…"
              className="w-full pl-9 pr-3 py-1.5 h-9 rounded-lg border border-[#D1D5DB] text-xs sm:text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
            />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs text-[#6B7280] font-medium">
              {filtered.length} role{filtered.length === 1 ? "" : "s"}
            </span>
            {embedded && canManageRoles && (
              <button
                type="button"
                onClick={openCreateModal}
                className="no-btn-slide inline-flex items-center gap-1.5 bg-[#47701E] text-white text-xs font-semibold rounded-lg px-3.5 py-2 hover:bg-[#3B5E18] transition cursor-pointer"
              >
                <Plus size={14} /> Create Role
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState embedded message="No roles match your search." />
        ) : (
          <div className="overflow-visible">
            <table className="w-full text-left text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280] font-medium text-xs">
                  <th className="px-5 py-3">Role Name</th>
                  <th className="px-5 py-3">Department</th>
                  <th className="px-5 py-3">Permissions</th>
                  <th className="px-5 py-3">Assigned Staff</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {filtered.map((role, idx) => {
                  const roleActions: RowActionItem[] = [
                    {
                      type: "button",
                      label: "View Details",
                      icon: <Shield size={13} className="text-[#6B7280]" />,
                      onClick: () => setDrawerRole(role),
                    },
                    ...(canManageRoles && (!role.is_super_admin || viewerIsSuperAdmin)
                      ? [
                          {
                            type: "button" as const,
                            label: "Edit Matrix",
                            icon: <Edit2 size={13} className="text-[#47701E]" />,
                            tone: "primary" as const,
                            onClick: () => openEditModal(role),
                          },
                        ]
                      : []),
                    ...(canManageRoles &&
                    !role.is_system &&
                    !role.is_super_admin &&
                    role.memberCount === 0
                      ? [
                          {
                            type: "button" as const,
                            label: "Delete Role",
                            icon: <Trash2 size={13} />,
                            tone: "danger" as const,
                            onClick: () => setDeleteTarget(role),
                          },
                        ]
                      : []),
                  ];
                  return (
                  <tr
                    key={role.id}
                    onClick={() => setDrawerRole(role)}
                    className="hover:bg-[#F9FAFB] transition cursor-pointer"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        {role.is_super_admin ? (
                          <ShieldCheck size={15} className="text-[#47701E] shrink-0" />
                        ) : (
                          <Shield size={15} className="text-[#6B7280] shrink-0" />
                        )}
                        <div>
                          <p className="font-semibold text-black">{role.name}</p>
                          {role.description && (
                            <p className="text-[11px] text-[#6B7280] max-w-md truncate">
                              {role.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-[#374151] whitespace-nowrap">
                      {role.department || "General"}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F3F4F6] text-black">
                        {role.is_super_admin
                          ? "Full System Access"
                          : `${role.permissions.length} permissions`}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-[#374151]">
                      <div className="inline-flex items-center gap-1.5">
                        <Users size={13} className="text-[#9CA3AF]" />
                        <span>{role.memberCount}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {role.is_active ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#23410C] bg-[#F1F7EA] border border-[#D4E8BE] px-2.5 py-0.5 rounded-full">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B7280] bg-[#F3F4F6] border border-[#E5E7EB] px-2.5 py-0.5 rounded-full">
                          Disabled
                        </span>
                      )}
                    </td>
                    <td
                      className="px-5 py-3.5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <RowActionsMenu
                        label={`Actions for ${role.name}`}
                        items={roleActions}
                        openUpward={filtered.length > 1 && idx >= filtered.length - 1}
                      />
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Side Drawer Quick-View */}
      <Sheet
        open={Boolean(drawerRole)}
        onClose={() => setDrawerRole(null)}
        title={drawerRole?.name || "Role Overview"}
        subtitle={drawerRole?.department || "Configurable Role"}
        size="lg"
        footer={
          drawerRole && canManageRoles ? (
            <div className="flex items-center justify-between w-full gap-2">
              <div>
                {!drawerRole.is_system && !drawerRole.is_super_admin && drawerRole.memberCount === 0 && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(drawerRole)}
                    className="no-btn-slide inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B3261E] border border-[#FECACA] hover:bg-[#FCE8E6] cursor-pointer"
                  >
                    <Trash2 size={13} /> Delete Role
                  </button>
                )}
              </div>
              {(!drawerRole.is_super_admin || viewerIsSuperAdmin) && (
                <button
                  type="button"
                  onClick={() => openEditModal(drawerRole)}
                  className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] cursor-pointer"
                >
                  <Edit2 size={13} /> Edit Role &amp; Permissions
                </button>
              )}
            </div>
          ) : undefined
        }
      >
        {drawerRole && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 border border-[#E5E7EB] rounded-xl divide-x divide-[#E5E7EB] bg-[#F9FAFB]">
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Department</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {drawerRole.department || "General"}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Assigned Staff</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {drawerRole.memberCount} user{drawerRole.memberCount === 1 ? "" : "s"}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#6B7280]">Type</p>
                <p className="text-xs font-semibold text-black mt-0.5">
                  {drawerRole.is_super_admin
                    ? "System Root"
                    : drawerRole.is_system
                    ? "Default Template"
                    : "Custom Role"}
                </p>
              </div>
            </div>

            {drawerRole.description && (
              <div>
                <h4 className="text-xs font-semibold text-black mb-1">Role Purpose</h4>
                <p className="text-xs text-[#4B5563] leading-relaxed">{drawerRole.description}</p>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold text-black mb-2">Included Permissions</h4>
              <div className="space-y-2">
                {PERMISSION_RESOURCES.map((res) => {
                  const groupPerms = ACTIVE_PERMISSION_CATALOG.filter(
                    (p) =>
                      p.resource === res &&
                      (drawerRole.is_super_admin || drawerRole.permissions.includes(p.key))
                  );
                  if (groupPerms.length === 0) return null;
                  return (
                    <div
                      key={res}
                      className="rounded-lg border border-[#E5E7EB] p-3 bg-[#F9FAFB]/60"
                    >
                      <p className="text-[11px] font-semibold text-black mb-1.5">
                        {RESOURCE_LABELS[res]}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {groupPerms.map((gp) => (
                          <span
                            key={gp.key}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] text-[11px] text-[#374151]"
                          >
                            <span>{gp.actionLabel}</span>
                            {gp.planned && (
                              <span className="text-[10px] font-medium px-1 py-0 rounded bg-[#F3F4F6] text-[#6B7280]">
                                Planned
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Sheet>

      {/* Role Permission Matrix Editor Modal */}
      <Dialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingRole ? `Edit Role · ${editingRole.name}` : "Create Custom Role"}
        subtitle="Select explicit view, creation, edit, approval, publishing, or administrative actions."
        size="2xl"
        closeDisabled={isPending}
      >
        <form onSubmit={handleSaveRole} className="space-y-5">
          {formError && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B3261E]">
              {formError}
            </div>
          )}

          {editingRole?.is_super_admin && (
            <div className="rounded-xl border border-[#D4E8BE] bg-[#F1F7EA] px-3.5 py-2.5 text-xs text-[#23410C] flex items-center gap-2">
              <Lock size={14} className="shrink-0 text-[#47701E]" />
              <span>
                The protected Super Admin role always retains complete system governance and cannot
                be disabled or stripped of permissions.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">
                Role Name <span className="text-[#B3261E]">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Promotions & Banners Coordinator"
                className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-black mb-1">
                Department <span className="text-[#B3261E]">*</span>
              </label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Marketing & Growth"
                className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-black mb-1">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Concise summary of ownership boundaries..."
                className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-black uppercase tracking-wider">
                Resource Permission Matrix ({selectedPerms.length} selected)
              </h3>
              {!editingRole?.is_super_admin && (
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-[#D1D5DB] text-[#47701E]"
                  />
                  Role Active
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[42dvh] overflow-y-auto pr-1">
              {PERMISSION_RESOURCES.map((resource) => {
                const groupPerms = ACTIVE_PERMISSION_CATALOG.filter((p) => p.resource === resource);
                const groupAllChecked = groupPerms.every((gp) => selectedPerms.includes(gp.key));
                return (
                  <div
                    key={resource}
                    className="rounded-xl border border-[#E5E7EB] p-3 bg-[#F9FAFB]/70 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#E5E7EB]">
                      <span className="text-xs font-bold text-black inline-flex items-center gap-1.5">
                        <span>{RESOURCE_LABELS[resource]}</span>
                        {groupPerms.every((gp) => gp.planned) && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F3F4F6] border border-[#E5E7EB] text-[#6B7280]">
                            Planned Module
                          </span>
                        )}
                      </span>
                      {!editingRole?.is_super_admin &&
                        (!groupPerms.some((gp) => gp.key.startsWith("team.")) ||
                          viewerIsSuperAdmin) && (
                        <button
                          type="button"
                          onClick={() => toggleGroup(resource)}
                          className="no-btn-slide inline-flex items-center gap-1 text-[11px] font-medium text-[#47701E] hover:underline cursor-pointer"
                        >
                          <CheckSquare size={12} />
                          {groupAllChecked ? "Clear all" : "Select all"}
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {groupPerms.map((perm) => {
                        const checked =
                          Boolean(editingRole?.is_super_admin) || selectedPerms.includes(perm.key);
                        const restrictedTeamPerm =
                          perm.key.startsWith("team.") && !viewerIsSuperAdmin;
                        const inputDisabled =
                          Boolean(editingRole?.is_super_admin) || restrictedTeamPerm;
                        return (
                          <label
                            key={perm.key}
                            className={`flex items-start gap-2 text-xs ${
                              inputDisabled ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={inputDisabled}
                              onChange={() => togglePerm(perm.key)}
                              className="mt-0.5 rounded border-[#D1D5DB] text-[#47701E]"
                            />
                            <div>
                              <p className="font-medium text-black leading-tight inline-flex flex-wrap items-center gap-1.5">
                                <span>{perm.actionLabel}</span>
                                {perm.planned && (
                                  <span className="text-[10px] font-medium px-1.5 py-0 rounded bg-[#F3F4F6] border border-[#E5E7EB] text-[#6B7280]">
                                    Planned Module
                                  </span>
                                )}
                                {restrictedTeamPerm && (
                                  <span className="text-[10px] font-medium px-1.5 py-0 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B3261E]">
                                    Super Admin Only
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-[#6B7280] leading-tight">
                                {perm.description}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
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
              {isPending && <Loader2 size={14} className="animate-spin" />}
              {editingRole ? "Save Role Changes" : "Create Role"}
            </button>
          </div>
        </form>
      </Dialog>

      {/* Delete Role Confirmation */}
      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete role "${deleteTarget?.name ?? ""}"?`}
        description="This permanently deletes this custom role template. Roles assigned to any staff member cannot be deleted."
        confirmLabel="Delete Role"
        variant="danger"
        loading={isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
