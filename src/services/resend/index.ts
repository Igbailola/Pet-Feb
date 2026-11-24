/**
 * Server-only Resend transactional email client.
 * Zero secrets are ever returned to callers or logged in delivery records.
 */

export interface SendTransactionalEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string | string[];
  tags?: Array<{ name: string; value: string }>;
}

export interface SendTransactionalEmailResult {
  status: "sent" | "not_configured" | "failed";
  providerId?: string;
  error?: string;
  retryable?: boolean;
}

export interface SendTransactionalEmailOptions {
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  retryDelayMs?: number;
}

const SIMPLE_EMAIL_REGEX = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;

export function extractEmailAddress(raw: string): string {
  const trimmed = raw.trim();
  const angleMatch = trimmed.match(/<([^<>]+)>/);
  if (angleMatch?.[1]) {
    return angleMatch[1].trim();
  }
  return trimmed;
}

export function isValidEmailAddress(raw: string): boolean {
  const extracted = extractEmailAddress(raw);
  return extracted.length > 0 && extracted.length <= 254 && SIMPLE_EMAIL_REGEX.test(extracted);
}

export function resolveResendSender(): {
  from: string | null;
  hasSenderValue: boolean;
  valid: boolean;
} {
  const resendFromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  const resendFromName = process.env.RESEND_FROM_NAME?.trim();
  const legacyFrom = process.env.EMAIL_FROM?.trim();

  if (resendFromEmail) {
    const emailPart = extractEmailAddress(resendFromEmail);
    const valid = isValidEmailAddress(emailPart);
    let formatted = resendFromEmail;
    if (!resendFromEmail.includes("<") && resendFromName) {
      const cleanName = resendFromName.replace(/[\r\n<>"]/g, "").trim();
      formatted = cleanName ? `${cleanName} <${emailPart}>` : emailPart;
    }
    return {
      from: valid ? formatted : null,
      hasSenderValue: true,
      valid,
    };
  }

  if (legacyFrom) {
    const valid = isValidEmailAddress(legacyFrom);
    return {
      from: valid ? legacyFrom : null,
      hasSenderValue: true,
      valid,
    };
  }

  return { from: null, hasSenderValue: false, valid: false };
}

export function getResendConfigDiagnostics(): {
  configured: boolean;
  hasApiKey: boolean;
  hasSender: boolean;
  senderValid: boolean;
} {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? "";
  const hasApiKey = apiKey.length > 0;
  const sender = resolveResendSender();
  return {
    configured: hasApiKey && sender.hasSenderValue && sender.valid && Boolean(sender.from),
    hasApiKey,
    hasSender: sender.hasSenderValue,
    senderValid: sender.valid,
  };
}

export function isResendConfigured(): boolean {
  return getResendConfigDiagnostics().configured;
}

function maskRecipientForLog(recipient: string): string {
  const email = extractEmailAddress(recipient);
  const atIdx = email.indexOf("@");
  if (atIdx <= 1) return "***";
  return `${email.slice(0, 2)}***${email.slice(atIdx)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function sanitizeResendErrorText(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/\bre_[A-Za-z0-9_]{10,}\b/g, "[REDACTED_KEY]")
    .replace(/([?&]token=)[^&\s]+/gi, "$1[REDACTED_TOKEN]")
    .slice(0, 200);
}

export async function sendTransactionalEmail(
  input: SendTransactionalEmailInput,
  options?: SendTransactionalEmailOptions
): Promise<SendTransactionalEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const sender = resolveResendSender();

  if (!apiKey || !sender.hasSenderValue) {
    return {
      status: "not_configured",
      error: "Resend environment variables are not configured.",
    };
  }

  if (!sender.valid || !sender.from) {
    return {
      status: "failed",
      error: "Configured Resend sender email address is malformed.",
      retryable: false,
    };
  }

  const rawRecipients = Array.isArray(input.to) ? input.to : [input.to];
  const recipients = rawRecipients.map((r) => r.trim()).filter(Boolean);
  if (recipients.length === 0 || recipients.some((r) => !isValidEmailAddress(r))) {
    return {
      status: "failed",
      error: "Invalid recipient email address.",
      retryable: false,
    };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const maxRetries = Math.max(0, Math.min(2, options?.maxRetries ?? 1));
  const retryDelayMs = Math.max(0, options?.retryDelayMs ?? 200);

  let lastResult: SendTransactionalEmailResult = {
    status: "failed",
    error: "Email delivery failed.",
    retryable: true,
  };

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const payload: Record<string, unknown> = {
        from: sender.from,
        to: recipients,
        subject: input.subject,
        html: input.html,
        text: input.text,
      };
      if (input.replyTo) {
        payload.reply_to = input.replyTo;
      }
      if (input.tags && input.tags.length > 0) {
        payload.tags = input.tags;
      }

      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const body = (await res.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        name?: string;
      };

      if (res.ok) {
        console.info("[resend] delivery_sent", {
          recipient: recipients.map(maskRecipientForLog),
          providerId: body.id ?? null,
        });
        return {
          status: "sent",
          providerId: body.id,
        };
      }

      const retryable = res.status === 429 || res.status >= 500;
      const safeMsg = body.message
        ? sanitizeResendErrorText(String(body.message))
        : `Resend HTTP ${res.status}`;
      lastResult = {
        status: "failed",
        error: safeMsg,
        retryable,
      };

      console.warn("[resend] delivery_failed", {
        recipient: recipients.map(maskRecipientForLog),
        httpStatus: res.status,
        attempt: attempt + 1,
        retryable,
      });

      if (!retryable || attempt >= maxRetries) {
        return lastResult;
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : "Network error during Resend request";
      lastResult = {
        status: "failed",
        error: sanitizeResendErrorText(rawMsg),
        retryable: true,
      };
      console.warn("[resend] delivery_network_error", {
        recipient: recipients.map(maskRecipientForLog),
        attempt: attempt + 1,
      });
      if (attempt >= maxRetries) {
        return lastResult;
      }
    }

    if (retryDelayMs > 0) {
      await sleep(retryDelayMs * (attempt + 1));
    }
  }

  return lastResult;
}
