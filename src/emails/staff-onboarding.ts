import {
  escapeHtml,
  formatEmailTimestamp,
  wrapPetFebEmailLayout,
} from "@/emails/layout";

export function buildStaffInvitationEmail(input: {
  recipientName: string;
  recipientEmail: string;
  department: string;
  roleNames: string[];
  activationUrl: string;
  expiresHours: number;
  expiresAtIso?: string;
  invitedByName: string;
  isResend?: boolean;
}) {
  const safeName = escapeHtml(input.recipientName);
  const safeEmail = escapeHtml(input.recipientEmail);
  const safeDept = escapeHtml(input.department);
  const rolesText =
    input.roleNames.length > 0 ? input.roleNames.join(", ") : "Custom Permissions";
  const safeRoles = escapeHtml(rolesText);
  const safeInviter = escapeHtml(input.invitedByName);
  const safeUrl = escapeHtml(input.activationUrl);
  const expiryDetail = input.expiresAtIso
    ? `${input.expiresHours} hours (expires ${formatEmailTimestamp(input.expiresAtIso)})`
    : `${input.expiresHours} hours`;
  const safeExpiry = escapeHtml(expiryDetail);

  const subject = input.isResend
    ? "Action Required (Updated Link): Activate your Pet-Feb Solar Staff Account"
    : "Action Required: Activate your Pet-Feb Solar Staff Account";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello ${safeName},</p>
    <p style="margin:0 0 16px 0;">
      <strong>${safeInviter}</strong> has ${
        input.isResend ? "reissued a fresh invitation link" : "invited you"
      } to join the <strong>Pet-Feb Solar Operations &amp; Admin Portal</strong>.
      ${
        input.isResend
          ? "Any previous activation links sent to this email address are now invalid."
          : ""
      }
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F9EC;border:1px solid #D2E8B5;border-radius:12px;margin:0 0 20px 0;">
      <tr>
        <td style="padding:14px 16px;font-size:13px;line-height:1.65;color:#1F3A0B;">
          <div><strong>Work Email:</strong> ${safeEmail}</div>
          <div><strong>Department:</strong> ${safeDept}</div>
          <div><strong>Assigned Role(s):</strong> ${safeRoles}</div>
          <div><strong>Link Validity:</strong> Single-use · ${safeExpiry}</div>
        </td>
      </tr>
    </table>

    <p style="margin:0 0 18px 0;">
      Click the button below to confirm your invited work email and create your private staff password:
    </p>

    <p style="margin:0 0 20px 0;">
      <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background:#47701E;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">
        Activate Staff Account
      </a>
    </p>

    <div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:12px 14px;margin:0 0 18px 0;">
      <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;color:#374151;">
        Button not working? Copy and paste this secure activation link into your browser:
      </p>
      <p style="margin:0;font-family:monospace;font-size:11px;line-height:1.5;word-break:break-all;color:#1B1C1C;">
        ${safeUrl}
      </p>
    </div>

    <div style="background:#FEF8E7;border:1px solid #FBE29A;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.55;color:#6E4800;">
      <strong>Security Notice:</strong> This activation link is strictly personal, expires automatically in ${safeExpiry}, and can only be used once. Do not forward this email. If you did not expect a Pet-Feb Solar staff invitation, ignore this message and notify a Pet-Feb Super Admin immediately.
    </div>
  `;

  const html = wrapPetFebEmailLayout({
    title: "Staff Portal Invitation",
    subtitle: input.isResend
      ? "Updated single-use account activation link"
      : "Complete your staff onboarding & set your password",
    eyebrow: "Pet-Feb Staff Onboarding",
    bodyHtml,
    footerNote:
      "Staff access is provisioned solely by Pet-Feb Super Admin invitation. Customer storefront accounts cannot be upgraded via invitation.",
  });

  const text = [
    `Hello ${input.recipientName},`,
    "",
    `${input.invitedByName} has ${
      input.isResend ? "reissued a fresh invitation link" : "invited you"
    } to the Pet-Feb Solar Admin Portal.`,
    input.isResend
      ? "Previous unused activation links sent for this invitation are now invalid."
      : "",
    "",
    `Work Email: ${input.recipientEmail}`,
    `Department: ${input.department}`,
    `Assigned Role(s): ${rolesText}`,
    `Validity: Single-use · ${expiryDetail}`,
    "",
    `Activate your staff account here: ${input.activationUrl}`,
    "",
    "Security notice: Do not forward or share this link. Once activated, sign in at the Pet-Feb Staff Portal.",
    "If you did not expect this invitation, please ignore this email or contact Pet-Feb Administration immediately.",
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  return { subject, html, text };
}

export function buildStaffRequestDecisionEmail(input: {
  recipientName: string;
  decision: "approved" | "rejected";
  note?: string | null;
}) {
  const safeName = escapeHtml(input.recipientName);
  const safeNote = input.note ? escapeHtml(input.note) : "";
  const isApproved = input.decision === "approved";

  const subject = isApproved
    ? "Pet-Feb Staff Access Request Approved"
    : "Update on your Pet-Feb Staff Access Request";

  const bodyHtml = isApproved
    ? `
      <p style="margin:0 0 12px 0;">Hello ${safeName},</p>
      <p style="margin:0 0 12px 0;">
        Your Pet-Feb Solar staff access request has been reviewed and approved. A separate email containing your single-use activation link will follow shortly.
      </p>
    `
    : `
      <p style="margin:0 0 12px 0;">Hello ${safeName},</p>
      <p style="margin:0 0 12px 0;">
        Thank you for submitting a request to access the Pet-Feb Solar Admin Portal. At this time, your request could not be approved.
      </p>
      ${
        safeNote
          ? `<div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:12px 14px;margin:0 0 14px 0;font-size:13px;color:#7F1D1D;"><strong>Reviewer note:</strong> ${safeNote}</div>`
          : ""
      }
      <p style="margin:0;color:#5C5C5C;font-size:13px;">
        If you believe this was in error or require access for an assigned operational role, please contact a Pet-Feb Super Admin directly.
      </p>
    `;

  const html = wrapPetFebEmailLayout({
    title: isApproved ? "Staff Access Request Approved" : "Staff Access Request Update",
    eyebrow: "Pet-Feb Staff Onboarding",
    bodyHtml,
  });

  const text = isApproved
    ? `Hello ${input.recipientName},\n\nYour Pet-Feb Solar staff access request has been approved. Check your inbox for your single-use activation link.\n`
    : `Hello ${input.recipientName},\n\nThank you for your request to access the Pet-Feb Solar Admin Portal. At this time, your request was not approved.${
        input.note ? `\n\nReviewer note: ${input.note}` : ""
      }\n\nPlease contact Pet-Feb Administration if you need assistance.\n`;

  return { subject, html, text };
}
