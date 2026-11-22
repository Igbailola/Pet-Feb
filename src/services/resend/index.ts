import type { EmailDeliveryStatus } from "@/services/buy-small/types";

export interface SendTransactionalEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendTransactionalEmailResult {
  status: EmailDeliveryStatus;
  providerId?: string;
  error?: string;
}

export function isResendConfigured(): boolean {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return false;
  return (
    apiKey.trim().length > 8 &&
    from.includes("@") &&
    !apiKey.includes("your_") &&
    !from.includes("example.com")
  );
}

/**
 * Sends a transactional email via Resend when configured.
 * Never pretends an email was sent when RESEND_API_KEY or EMAIL_FROM is absent.
 */
export async function sendTransactionalEmail(
  input: SendTransactionalEmailInput
): Promise<SendTransactionalEmailResult> {
  if (!isResendConfigured()) {
    return {
      status: "not_configured",
      error: "RESEND_API_KEY or EMAIL_FROM is not configured.",
    };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM!.trim(),
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
      cache: "no-store",
    });

    const json = (await res.json()) as { id?: string; message?: string };
    if (!res.ok) {
      return {
        status: "failed",
        error: json.message || `Resend returned HTTP ${res.status}`,
      };
    }

    return {
      status: "sent",
      providerId: json.id,
    };
  } catch (err) {
    return {
      status: "failed",
      error: err instanceof Error ? err.message : "Failed sending email via Resend.",
    };
  }
}
