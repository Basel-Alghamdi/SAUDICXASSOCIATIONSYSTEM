import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { paymentMode } from "@/lib/integrations/payments";
import { getApplicationByToken, getPlan, pendingPayment } from "@/features/membership/service";
import { MockCheckout } from "./MockCheckout";
import { checkoutRedirect, formatAmount, maskPhone } from "./checkout";

export const metadata: Metadata = { title: "إتمام الدفع", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Demo-mode stand-in for the payment provider's hosted checkout, so the demo walks the real journey:
 * payment link → checkout → bank check → status page. With real payments this page sends you back to /join/pay.
 */
export default async function CheckoutPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (paymentMode() !== "mock") redirect(`/join/pay/${token}`);
  const app = await getApplicationByToken(token);
  if (!app) notFound();
  const [plan, payment] = await Promise.all([getPlan({ id: app.plan_id }), app.status === "awaiting_payment" ? pendingPayment(app) : null]);
  const to = checkoutRedirect({ mode: paymentMode(), token, status: app.status, hasPayment: Boolean(payment) });
  if (to || !payment) redirect(to ?? `/join/status/${token}`);

  const months = plan?.duration_months ?? 12;
  return (
    <MockCheckout
      token={token}
      amount={formatAmount(Number(payment.amount_sar))}
      item={{
        title: `${app.kind === "renewal" ? "تجديد" : "عضوية"} ${plan?.name_ar ?? ""}`.trim(),
        duration: `${months} شهراً`,
        holder: app.applicant_name ?? "",
      }}
      phoneTail={maskPhone(app.applicant_phone)}
    />
  );
}
