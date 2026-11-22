import { NextResponse, type NextRequest } from "next/server";
import { verifyPaystackTransaction } from "@/services/paystack";
import {
  createSupabaseBuySmallLedgerStore,
  processVerifiedBuySmallPayment,
} from "@/services/buy-small/payment-processor";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const reference =
    searchParams.get("reference")?.trim() ||
    searchParams.get("trxref")?.trim() ||
    "";

  const redirectUrl = request.nextUrl.clone();
  redirectUrl.pathname = "/account";
  redirectUrl.search = "";

  if (!reference) {
    redirectUrl.searchParams.set("buy_small_payment", "missing_reference");
    return NextResponse.redirect(redirectUrl);
  }

  try {
    // Always verify transaction server-side with Paystack before updating state
    const verification = await verifyPaystackTransaction(reference);
    const store = createSupabaseBuySmallLedgerStore();
    const result = await processVerifiedBuySmallPayment({
      store,
      paymentReference: reference,
      verification,
      source: "paystack_callback",
    });

    if (
      result.outcome === "activated" ||
      result.outcome === "installment_recorded" ||
      result.outcome === "completed" ||
      result.outcome === "already_verified"
    ) {
      redirectUrl.searchParams.set("buy_small_payment", result.outcome);
    } else if (result.outcome === "failed") {
      redirectUrl.searchParams.set("buy_small_payment", "failed");
    } else {
      redirectUrl.searchParams.set("buy_small_payment", "pending");
    }
    redirectUrl.searchParams.set("ref", reference);
  } catch {
    redirectUrl.searchParams.set("buy_small_payment", "pending");
    redirectUrl.searchParams.set("ref", reference);
  }

  return NextResponse.redirect(redirectUrl);
}
