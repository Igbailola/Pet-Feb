import crypto from "node:crypto";

const PAYSTACK_API_BASE = "https://api.paystack.co";

export interface PaystackInitParams {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

export interface PaystackInitResult {
  success: boolean;
  authorizationUrl?: string;
  accessCode?: string;
  reference?: string;
  error?: string;
  notConfigured?: boolean;
}

export interface PaystackVerifyResult {
  verified: boolean;
  status: "success" | "failed" | "pending";
  reference: string;
  amountKobo: number;
  currency: string;
  transactionId: string | null;
  channel: string | null;
  gatewayResponse: string | null;
  sanitizedPayload: Record<string, unknown>;
  error?: string;
}

export function isPaystackConfigured(): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || typeof secret !== "string") return false;
  const trimmed = secret.trim();
  return (
    trimmed.length >= 16 &&
    !trimmed.includes("your_") &&
    !trimmed.includes("REPLACE")
  );
}

/**
 * Strips sensitive card/authorization credentials so raw card metadata is never stored.
 */
export function sanitizePaystackPayload(
  raw: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!raw || typeof raw !== "object") return {};
  return {
    id: raw.id ?? null,
    domain: raw.domain ?? null,
    status: raw.status ?? null,
    reference: raw.reference ?? null,
    amount: raw.amount ?? null,
    currency: raw.currency ?? null,
    channel: raw.channel ?? null,
    paid_at: raw.paid_at ?? null,
    gateway_response: raw.gateway_response ?? null,
  };
}

export function verifyPaystackWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secretOverride?: string
): boolean {
  const secret = secretOverride ?? process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !signatureHeader) return false;
  const expected = crypto
    .createHmac("sha512", secret.trim())
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader.trim().toLowerCase(), "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function initializePaystackTransaction(
  params: PaystackInitParams
): Promise<PaystackInitResult> {
  if (!isPaystackConfigured()) {
    return {
      success: false,
      notConfigured: true,
      error:
        "Paystack payment integration is not configured yet (PAYSTACK_SECRET_KEY is not set in server environment).",
    };
  }

  try {
    const res = await fetch(`${PAYSTACK_API_BASE}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY!.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: params.email,
        amount: Math.round(params.amountKobo),
        currency: "NGN",
        reference: params.reference,
        callback_url: params.callbackUrl,
        metadata: params.metadata ?? {},
      }),
      cache: "no-store",
    });

    const json = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        authorization_url?: string;
        access_code?: string;
        reference?: string;
      };
    };

    if (!res.ok || !json.status || !json.data?.authorization_url) {
      return {
        success: false,
        error: json.message || "Unable to initialize Paystack checkout.",
      };
    }

    return {
      success: true,
      authorizationUrl: json.data.authorization_url,
      accessCode: json.data.access_code,
      reference: json.data.reference || params.reference,
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Network error communicating with Paystack.",
    };
  }
}

export async function verifyPaystackTransaction(
  reference: string
): Promise<PaystackVerifyResult> {
  const emptyFail = (error: string): PaystackVerifyResult => ({
    verified: false,
    status: "pending",
    reference,
    amountKobo: 0,
    currency: "NGN",
    transactionId: null,
    channel: null,
    gatewayResponse: error,
    sanitizedPayload: {},
    error,
  });

  if (!isPaystackConfigured()) {
    return emptyFail("PAYSTACK_SECRET_KEY is not configured.");
  }

  try {
    const res = await fetch(
      `${PAYSTACK_API_BASE}/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY!.trim()}`,
        },
        cache: "no-store",
      }
    );

    const json = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: Record<string, unknown>;
    };

    if (!res.ok || !json.status || !json.data) {
      return emptyFail(json.message || "Unable to verify payment with Paystack.");
    }

    const d = json.data;
    const rawStatus = String(d.status || "").toLowerCase();
    const mappedStatus: "success" | "failed" | "pending" =
      rawStatus === "success"
        ? "success"
        : rawStatus === "failed" || rawStatus === "abandoned" || rawStatus === "reversed"
        ? "failed"
        : "pending";

    return {
      verified: mappedStatus === "success",
      status: mappedStatus,
      reference: String(d.reference || reference),
      amountKobo: Number(d.amount || 0),
      currency: String(d.currency || "NGN").toUpperCase(),
      transactionId: d.id != null ? String(d.id) : null,
      channel: typeof d.channel === "string" ? d.channel : null,
      gatewayResponse:
        typeof d.gateway_response === "string" ? d.gateway_response : null,
      sanitizedPayload: sanitizePaystackPayload(d),
    };
  } catch (err) {
    return emptyFail(
      err instanceof Error ? err.message : "Failed connecting to Paystack verify API."
    );
  }
}
