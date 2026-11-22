import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isPaystackConfigured,
  sanitizePaystackPayload,
  verifyPaystackTransaction,
  verifyPaystackWebhookSignature,
} from "@/services/paystack";
import {
  createSupabaseBuySmallLedgerStore,
  processVerifiedBuySmallPayment,
  type ProviderVerificationPayload,
} from "@/services/buy-small/payment-processor";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  if (!verifyPaystackWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid Paystack webhook signature." },
      { status: 401 }
    );
  }

  let payload: {
    event?: string;
    data?: Record<string, unknown>;
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const eventType = String(payload.event || "");
  const data = payload.data ?? {};
  const reference = typeof data.reference === "string" ? data.reference.trim() : "";
  const providerEventId = String(
    data.id != null ? `${eventType}:${data.id}` : `${eventType}:${reference}`
  );

  if (!eventType || !reference) {
    return NextResponse.json({ received: true, ignored: true });
  }

  const adminClient = createAdminClient();

  const { error: insertErr } = await adminClient
    .from("payment_webhook_events")
    .insert({
      provider: "paystack",
      provider_event_id: providerEventId,
      event_type: eventType,
      payment_reference: reference,
      signature_valid: true,
      processed: false,
      payload_summary: sanitizePaystackPayload(data),
    });

  if (insertErr) {
    if (insertErr.code === "23505") {
      const { data: existingWebhook } = await adminClient
        .from("payment_webhook_events")
        .select("processed")
        .eq("provider", "paystack")
        .eq("provider_event_id", providerEventId)
        .maybeSingle();

      if (existingWebhook?.processed) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    } else {
      return NextResponse.json({ error: "Webhook persistence error." }, { status: 500 });
    }
  }

  if (eventType !== "charge.success" && eventType !== "charge.failed") {
    await adminClient
      .from("payment_webhook_events")
      .update({ processed: true, processed_at: new Date().toISOString() })
      .eq("provider", "paystack")
      .eq("provider_event_id", providerEventId);
    return NextResponse.json({ received: true, ignored: true });
  }

  try {
    let verification: ProviderVerificationPayload = {
      status: eventType === "charge.success" ? "success" : "failed",
      amountKobo: Number(data.amount || 0),
      currency: String(data.currency || "NGN").toUpperCase(),
      transactionId: data.id != null ? String(data.id) : null,
      channel: typeof data.channel === "string" ? data.channel : null,
      gatewayResponse:
        typeof data.gateway_response === "string" ? data.gateway_response : null,
      sanitizedPayload: sanitizePaystackPayload(data),
    };

    if (eventType === "charge.success" && isPaystackConfigured()) {
      const apiVerify = await verifyPaystackTransaction(reference);
      verification = {
        status: apiVerify.status,
        amountKobo: apiVerify.amountKobo,
        currency: apiVerify.currency,
        transactionId: apiVerify.transactionId,
        channel: apiVerify.channel,
        gatewayResponse: apiVerify.gatewayResponse,
        sanitizedPayload: apiVerify.sanitizedPayload,
      };
    }

    const store = createSupabaseBuySmallLedgerStore(adminClient);
    await processVerifiedBuySmallPayment({
      store,
      paymentReference: reference,
      verification,
      source: "paystack_webhook",
    });

    await adminClient
      .from("payment_webhook_events")
      .update({ processed: true, processed_at: new Date().toISOString() })
      .eq("provider", "paystack")
      .eq("provider_event_id", providerEventId);

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Paystack webhook processing error:", err);
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
