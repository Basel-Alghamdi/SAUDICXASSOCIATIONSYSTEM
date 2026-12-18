import "server-only";
import { env } from "@/lib/env";

// Payments: Tap (TEST mode only) when TAP_SECRET_KEY is set, otherwise a clearly labelled
// «دفع تجريبي» mock. Both end in the same activation code path.

const TAP_API = "https://api.tap.company/v2";

export type PaymentMode = "tap" | "mock";

export function paymentMode(): PaymentMode {
  const key = env.tapSecretKey();
  // Safety: only test keys are used by this build; a live key falls back to the mock.
  return key && key.startsWith("sk_test_") ? "tap" : "mock";
}

export type CheckoutInput = {
  amountSar: number;
  description: string;
  reference: string; // our payment id
  customer: { name: string; email: string; phone: string };
  returnUrl: string;
  webhookUrl?: string;
};

/** Creates a Tap charge and returns its hosted payment page URL. */
export async function createTapCheckout(input: CheckoutInput): Promise<{ chargeId: string; url: string }> {
  const [first, ...rest] = input.customer.name.trim().split(/\s+/);
  const res = await fetch(`${TAP_API}/charges`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.tapSecretKey()}`, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      amount: input.amountSar,
      currency: "SAR",
      threeDSecure: true,
      save_card: false,
      description: input.description,
      reference: { transaction: input.reference, order: input.reference },
      customer: {
        first_name: first || input.customer.name,
        last_name: rest.join(" ") || undefined,
        email: input.customer.email,
        phone: { country_code: "966", number: input.customer.phone.replace(/^0/, "") },
      },
      source: { id: "src_all" },
      redirect: { url: input.returnUrl },
      ...(input.webhookUrl ? { post: { url: input.webhookUrl } } : {}),
      metadata: { payment_id: input.reference },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; transaction?: { url?: string }; errors?: unknown };
  if (!res.ok || !body.id || !body.transaction?.url) {
    throw new Error(`Tap charge failed: HTTP ${res.status} ${JSON.stringify(body.errors ?? body).slice(0, 300)}`);
  }
  return { chargeId: body.id, url: body.transaction.url };
}

/** Reads a Tap charge; "CAPTURED" means paid. */
export async function getTapCharge(chargeId: string): Promise<{ paid: boolean; status: string; amount: number; reference: string | null }> {
  const res = await fetch(`${TAP_API}/charges/${encodeURIComponent(chargeId)}`, {
    headers: { Authorization: `Bearer ${env.tapSecretKey()}`, accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => ({}))) as { status?: string; amount?: number; reference?: { transaction?: string } };
  if (!res.ok) throw new Error(`Tap charge lookup failed: HTTP ${res.status}`);
  return { paid: body.status === "CAPTURED", status: body.status ?? "UNKNOWN", amount: Number(body.amount ?? 0), reference: body.reference?.transaction ?? null };
}
