/**
 * Shared Pet-Feb Solar HTML escaping and branded email layout helpers.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatEmailTimestamp(isoOrDate: string | Date): string {
  const dt = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return String(isoOrDate);
  return (
    new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Africa/Lagos",
    }).format(dt) + " WAT"
  );
}

export function wrapPetFebEmailLayout(input: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const eyebrow = input.eyebrow || "Pet-Feb Solar";
  const footerNote =
    input.footerNote ||
    "Need assistance? Contact Pet-Feb Solar Support through our official portal or reply to your administrator coordinator.";

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background:#FBF9F8;font-family:Roboto,Arial,sans-serif;color:#1B1C1C;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FBF9F8;padding:28px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #D9D9D9;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:#47701E;border-bottom:4px solid #7BB042;padding:24px 28px;color:#ffffff;">
                <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#F5B82E;font-weight:700;">
                  ${escapeHtml(eyebrow)}
                </p>
                <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:700;color:#ffffff;">
                  ${escapeHtml(input.title)}
                </h1>
                ${
                  input.subtitle
                    ? `<p style="margin:6px 0 0 0;font-size:13px;line-height:1.5;color:#E8F3DA;">${escapeHtml(input.subtitle)}</p>`
                    : ""
                }
              </td>
            </tr>
            <tr>
              <td style="padding:26px 28px;font-size:14px;line-height:1.6;color:#333333;">
                ${input.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="background:#F8FAF5;padding:16px 28px;border-top:1px solid #E5E7EB;font-size:12px;line-height:1.5;color:#5C5C5C;">
                <p style="margin:0 0 6px 0;">${escapeHtml(footerNote)}</p>
                <p style="margin:0;color:#767676;">Pet-Feb Solar Ltd · Clean Energy, Honest Accountability</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
