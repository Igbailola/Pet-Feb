"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/admin/toast";
import { inviteStaffMemberAction } from "@/app/actions/team";
import type { StaffRoleItem } from "@/lib/staff-queries";
import { Check, Copy, Link2, Loader2, Mail, ShieldCheck, UserPlus } from "lucide-react";

interface InviteStaffDialogProps {
  open: boolean;
  onClose: () => void;
  roles: StaffRoleItem[];
  viewerIsSuperAdmin: boolean;
}

export function InviteStaffDialog({
  open,
  onClose,
  roles,
  viewerIsSuperAdmin,
}: InviteStaffDialogProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("Operations");
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const hasUnsavedChanges = Boolean(
    !previewUrl && (fullName.trim() || email.trim() || selectedRoleIds.length > 0)
  );

  const resetAndClose = () => {
    setFullName("");
    setEmail("");
    setPhone("");
    setDepartment("Operations");
    setSelectedRoleIds([]);
    setExpiresInHours(72);
    setError(null);
    setPreviewUrl(null);
    setCopied(false);
    onClose();
  };

  const toggleRole = (role: StaffRoleItem) => {
    if (role.is_super_admin && !viewerIsSuperAdmin) return;
    setSelectedRoleIds((prev) => {
      const next = prev.includes(role.id)
        ? prev.filter((id) => id !== role.id)
        : [...prev, role.id];
      return next;
    });
    if (!department.trim() && role.department) {
      setDepartment(role.department);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await inviteStaffMemberAction({
        fullName,
        email,
        phone: phone || undefined,
        department,
        roleIds: selectedRoleIds,
        expiresInHours,
      });

      if (res.error) {
        setError(res.error);
        return;
      }

      showToast(res.message || "Staff invitation created.", "success");
      router.refresh();
      if (res.emailPreviewUrl) {
        setPreviewUrl(res.emailPreviewUrl);
      } else {
        resetAndClose();
      }
    });
  };

  const assignableRoles = roles.filter(
    (r) => r.is_active && (!r.is_super_admin || viewerIsSuperAdmin)
  );

  return (
    <Dialog
      open={open}
      onClose={resetAndClose}
      title="Invite New Staff Member"
      subtitle="Issue a time-limited single-use onboarding link with least-privilege role assignment."
      size="lg"
      hasUnsavedChanges={hasUnsavedChanges}
      closeDisabled={isPending}
    >
      {previewUrl ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#D4E8BE] bg-[#F1F7EA] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#23410C]">
              <ShieldCheck size={16} className="text-[#47701E]" />
              <span>Invitation generated for {email}</span>
            </div>
            <p className="text-xs text-[#374151] leading-relaxed">
              Resend transactional email delivery is not configured in this environment, so no email
              was sent externally. Share this secure one-time activation link with the staff member:
            </p>
            <div className="flex items-center gap-2 bg-white border border-[#D4E8BE] rounded-lg px-3 py-2">
              <Link2 size={14} className="text-[#47701E] shrink-0" />
              <code className="text-[11px] text-black font-mono break-all flex-1">
                {previewUrl}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(previewUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="no-btn-slide inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#47701E] text-white text-[11px] font-semibold hover:bg-[#3B5E18] cursor-pointer shrink-0"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={resetAndClose}
              className="no-btn-slide px-4 py-2 rounded-lg bg-[#47701E] text-white text-xs font-semibold hover:bg-[#3B5E18] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5 p-1">
          {error && (
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#B3261E]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-black mb-1.5">
                Full Name <span className="text-[#B3261E]">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Chinedu Okafor"
                className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-black mb-1.5">
                Work Email <span className="text-[#B3261E]">*</span>
              </label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@petfebsolar.com"
                  className="w-full rounded-lg border border-[#D1D5DB] pl-9 pr-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-black mb-1.5">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 800 000 0000"
                className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-black mb-1.5">
                Department <span className="text-[#B3261E]">*</span>
              </label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g., Verification & Compliance"
                className="w-full rounded-lg border border-[#D1D5DB] px-3 py-2 text-sm text-black focus:outline-none focus:ring-2 focus:ring-[#47701E]/20 focus:border-[#47701E]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-black">
                Assign Role(s) <span className="text-[#B3261E]">*</span>
              </label>
              <span className="text-[11px] text-[#6B7280]">
                {selectedRoleIds.length} selected
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
              {assignableRoles.map((role) => {
                const checked = selectedRoleIds.includes(role.id);
                return (
                  <label
                    key={role.id}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                      checked
                        ? "border-[#47701E] bg-[#F1F7EA]"
                        : "border-[#E5E7EB] bg-white hover:border-[#D1D5DB]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRole(role)}
                      className="mt-0.5 rounded border-[#D1D5DB] text-[#47701E] focus:ring-[#47701E]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-black leading-tight">{role.name}</p>
                      <p className="text-[11px] text-[#6B7280] mt-0.5 line-clamp-2">
                        {role.department || "General"} · {role.permissions.length} permissions
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5E7EB]">
            <div className="flex items-center gap-2 text-xs text-[#6B7280]">
              <span>Link expires in:</span>
              <Select
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
                className="h-9 rounded-lg border border-[#D1D5DB] bg-white pl-3 text-xs font-medium text-black cursor-pointer"
              >
                <option value={24}>24 hours</option>
                <option value={72}>72 hours (Recommended)</option>
                <option value={168}>7 days</option>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetAndClose}
                disabled={isPending}
                className="no-btn-slide px-3.5 py-2 rounded-lg text-xs font-medium border border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F9FAFB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || selectedRoleIds.length === 0}
                className="no-btn-slide inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#47701E] text-white hover:bg-[#3B5E18] disabled:opacity-50 cursor-pointer"
              >
                {isPending ? <Loader2 size={14} className="animate-spin" /> : <UserPlus size={14} />}
                Send Invitation
              </button>
            </div>
          </div>
        </form>
      )}
    </Dialog>
  );
}
