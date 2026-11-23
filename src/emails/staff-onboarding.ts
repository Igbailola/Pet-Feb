export function buildStaffInvitationEmail(input: {
  recipientName: string;
  recipientEmail: string;
  department: string | null;
  roleNames: string[];
  activationUrl: string;
  expiresHours: number;
  invitedByName: string;
}): { subject: string; html: string; text: string } {
  const rolesText =
    input.roleNames.length > 0 ? input.roleNames.join(", ") : "Assigned Staff Role";
  const deptText = input.department || "Pet-Feb Operations";
  const subject = "You are invited to join Pet-Feb Solar Admin Portal";

  const html = `
<!DOCTYPE html>
<html>
  <body style="font-family: Arial, sans-serif; color: #111827; background: #F9FAFB; padding: 24px;">
    <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 28px;">
      <p style="font-size: 12px; font-weight: 700; color: #47701E; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 8px;">
        Pet-Feb Staff Onboarding
      </p>
      <h1 style="font-size: 20px; margin: 0 0 12px; color: #000000;">
        Activate Your Pet-Feb Staff Account
      </h1>
      <p style="font-size: 14px; line-height: 1.6; color: #333333;">
        Hello ${input.recipientName},
      </p>
      <p style="font-size: 14px; line-height: 1.6; color: #333333;">
        <strong>${input.invitedByName}</strong> has invited you to access the Pet-Feb Solar Admin Portal.
      </p>
      <div style="background: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px; padding: 14px; margin: 16px 0; font-size: 13px;">
        <div><strong>Work Email:</strong> ${input.recipientEmail}</div>
        <div><strong>Department:</strong> ${deptText}</div>
        <div><strong>Assigned Role(s):</strong> ${rolesText}</div>
      </div>
      <p style="font-size: 14px; line-height: 1.6; color: #333333;">
        This secure, single-use activation link expires in <strong>${input.expiresHours} hours</strong>. Click below to confirm your email and set your own password:
      </p>
      <div style="margin: 22px 0;">
        <a href="${input.activationUrl}" style="display: inline-block; background: #47701E; color: #FFFFFF; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 22px; border-radius: 8px;">
          Activate Staff Account
        </a>
      </div>
      <p style="font-size: 12px; color: #6B7280; line-height: 1.5;">
        If you did not expect this invitation, please ignore this email or contact Pet-Feb Administration. Do not share this activation link with anyone.
      </p>
    </div>
  </body>
</html>`.trim();

  const text = [
    `Hello ${input.recipientName},`,
    "",
    `${input.invitedByName} has invited you to the Pet-Feb Solar Admin Portal.`,
    `Work Email: ${input.recipientEmail}`,
    `Department: ${deptText}`,
    `Assigned Role(s): ${rolesText}`,
    "",
    `Activate your account (single-use link valid for ${input.expiresHours} hours):`,
    input.activationUrl,
    "",
    "Never share this activation link.",
  ].join("\n");

  return { subject, html, text };
}

export function buildStaffRequestDecisionEmail(input: {
  recipientName: string;
  decision: "rejected";
  note?: string | null;
}): { subject: string; html: string; text: string } {
  const subject = "Update on your Pet-Feb Staff Access Request";
  const reasonLine = input.note?.trim()
    ? `Reviewer note: ${input.note.trim()}`
    : "Your request was declined at this time.";

  const html = `
<!DOCTYPE html>
<html>
  <body style="font-family: Arial, sans-serif; color: #111827; background: #F9FAFB; padding: 24px;">
    <div style="max-width: 560px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; padding: 28px;">
      <h1 style="font-size: 19px; margin: 0 0 12px; color: #000000;">Pet-Feb Staff Access Update</h1>
      <p style="font-size: 14px; color: #333333; line-height: 1.6;">
        Hello ${input.recipientName},
      </p>
      <p style="font-size: 14px; color: #333333; line-height: 1.6;">
        Thank you for submitting an access request for the Pet-Feb Admin Portal. After review, your request was not approved.
      </p>
      <p style="font-size: 13px; background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; padding: 12px; border-radius: 8px;">
        ${reasonLine}
      </p>
    </div>
  </body>
</html>`.trim();

  const text = [
    `Hello ${input.recipientName},`,
    "",
    "After review by a Pet-Feb Super Admin, your staff access request was not approved.",
    reasonLine,
  ].join("\n");

  return { subject, html, text };
}
