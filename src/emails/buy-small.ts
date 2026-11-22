export interface BuySmallEmailTemplateResult {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#FBF9F8;font-family:Arial,Helvetica,sans-serif;color:#1B1C1C;">
  <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:16px;padding:28px;">
    <div style="margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid #F3F4F6;">
      <strong style="font-size:16px;color:#47701E;">Pet-Feb Solar — Buy Small</strong>
    </div>
    <h1 style="font-size:20px;line-height:1.3;margin:0 0 12px 0;color:#111827;">${escapeHtml(title)}</h1>
    ${bodyHtml}
    <div style="margin-top:24px;padding-top:14px;border-top:1px solid #F3F4F6;font-size:12px;color:#6B7280;">
      Pet-Feb Solar Ltd · Manage your plan in your Customer Account (/account).
    </div>
  </div>
</body>
</html>`;
}

export function buildBuySmallApprovedEmail(input: {
  customerName: string;
  productName: string;
  agreementRef: string;
  depositAmountFormatted: string;
  totalPlanFormatted: string;
  installmentSummary: string;
}): BuySmallEmailTemplateResult {
  const title = "Your Buy Small Application Has Been Approved!";
  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px 0;">Hello ${escapeHtml(input.customerName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px 0;">
      Congratulations! Your Buy Small application for <strong>${escapeHtml(input.productName)}</strong> has been reviewed and approved. You can now proceed with your initial deposit payment (${escapeHtml(input.depositAmountFormatted)}) from your Customer Account to activate your plan.
    </p>
    <div style="background:#F8FAF4;border:1px solid #D4E8BE;border-radius:12px;padding:14px;font-size:13px;line-height:1.6;">
      <div><strong>Agreement Ref:</strong> ${escapeHtml(input.agreementRef)}</div>
      <div><strong>Total Plan Amount:</strong> ${escapeHtml(input.totalPlanFormatted)}</div>
      <div><strong>Required Initial Deposit:</strong> ${escapeHtml(input.depositAmountFormatted)}</div>
      <div><strong>Installment Arrangement:</strong> ${escapeHtml(input.installmentSummary)}</div>
    </div>`;
  return {
    subject: `Approved: Pet-Feb Buy Small Application (${input.agreementRef})`,
    html: wrapEmailLayout(title, bodyHtml),
    text: `${title}\n\nHello ${input.customerName},\nYour Buy Small application for ${input.productName} (${input.agreementRef}) has been approved.\nRequired initial deposit: ${input.depositAmountFormatted}\nTotal plan amount: ${input.totalPlanFormatted}\nArrangement: ${input.installmentSummary}\n\nSign in to /account to pay your initial deposit and activate your plan.`,
  };
}

export function buildBuySmallActivatedEmail(input: {
  customerName: string;
  productName: string;
  agreementRef: string;
  amountPaidFormatted: string;
  outstandingBalanceFormatted: string;
  nextPaymentDate: string;
}): BuySmallEmailTemplateResult {
  const title = "Your Buy Small Purchase Was Successful!";
  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px 0;">Hello ${escapeHtml(input.customerName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px 0;">
      Your initial payment has been verified and your Buy Small plan for <strong>${escapeHtml(input.productName)}</strong> is now active.
    </p>
    <div style="background:#F8FAF4;border:1px solid #D4E8BE;border-radius:12px;padding:14px;font-size:13px;line-height:1.6;">
      <div><strong>Agreement Ref:</strong> ${escapeHtml(input.agreementRef)}</div>
      <div><strong>Verified Amount Paid:</strong> ${escapeHtml(input.amountPaidFormatted)}</div>
      <div><strong>Outstanding Balance:</strong> ${escapeHtml(input.outstandingBalanceFormatted)}</div>
      <div><strong>Next Payment Date:</strong> ${escapeHtml(input.nextPaymentDate)}</div>
    </div>`;
  return {
    subject: `Plan Active: Pet-Feb Buy Small (${input.agreementRef})`,
    html: wrapEmailLayout(title, bodyHtml),
    text: `${title}\n\nAgreement Ref: ${input.agreementRef}\nProduct: ${input.productName}\nAmount Paid: ${input.amountPaidFormatted}\nOutstanding Balance: ${input.outstandingBalanceFormatted}\nNext Payment Date: ${input.nextPaymentDate}`,
  };
}

export function buildBuySmallInstallmentEmail(input: {
  customerName: string;
  productName: string;
  agreementRef: string;
  paymentRef: string;
  amountPaidFormatted: string;
  outstandingBalanceFormatted: string;
  completed: boolean;
}): BuySmallEmailTemplateResult {
  const title = input.completed
    ? "Buy Small Plan Completed!"
    : "Buy Small Installment Payment Confirmed";
  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px 0;">Hello ${escapeHtml(input.customerName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px 0;">
      ${
        input.completed
          ? `Congratulations! Your final installment for <strong>${escapeHtml(input.productName)}</strong> (${escapeHtml(input.agreementRef)}) has been verified and your outstanding balance is now ₦0.`
          : `We verified your installment payment (${escapeHtml(input.paymentRef)}) for <strong>${escapeHtml(input.productName)}</strong>.`
      }
    </p>
    <div style="background:#F8FAF4;border:1px solid #D4E8BE;border-radius:12px;padding:14px;font-size:13px;line-height:1.6;">
      <div><strong>Payment Ref:</strong> ${escapeHtml(input.paymentRef)}</div>
      <div><strong>Amount Paid:</strong> ${escapeHtml(input.amountPaidFormatted)}</div>
      <div><strong>Outstanding Balance:</strong> ${escapeHtml(input.outstandingBalanceFormatted)}</div>
    </div>`;
  return {
    subject: input.completed
      ? `Completed: Pet-Feb Buy Small Plan (${input.agreementRef})`
      : `Payment Confirmed: ${input.agreementRef}`,
    html: wrapEmailLayout(title, bodyHtml),
    text: `${title}\nAgreement: ${input.agreementRef}\nPayment Ref: ${input.paymentRef}\nAmount Paid: ${input.amountPaidFormatted}\nOutstanding Balance: ${input.outstandingBalanceFormatted}`,
  };
}

export function buildBuySmallPaymentFailedEmail(input: {
  customerName: string;
  agreementRef: string;
  paymentRef: string;
  reason: string;
}): BuySmallEmailTemplateResult {
  const title = "Buy Small Payment Could Not Be Verified";
  const bodyHtml = `
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px 0;">Hello ${escapeHtml(input.customerName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px 0;">
      Your payment attempt (<strong>${escapeHtml(input.paymentRef)}</strong>) for agreement <strong>${escapeHtml(input.agreementRef)}</strong> did not succeed: ${escapeHtml(input.reason)}. Your plan balance has not changed; please sign in to /account to retry payment.
    </p>`;
  return {
    subject: `Payment Action Needed: ${input.agreementRef}`,
    html: wrapEmailLayout(title, bodyHtml),
    text: `${title}\nAgreement: ${input.agreementRef}\nPayment Ref: ${input.paymentRef}\nReason: ${input.reason}`,
  };
}
