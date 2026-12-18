// Demo-mode checkout (stands in for the payment provider's hosted page). Pure helpers; unit-tested.

/** Where a visitor goes instead of the demo checkout, or null to show it. */
export function checkoutRedirect(o: { mode: "tap" | "mock"; token: string; status: string; hasPayment: boolean }): string | null {
  if (o.mode !== "mock") return `/join/pay/${o.token}`; // real payments use the provider's own checkout page
  if (o.status !== "awaiting_payment" || !o.hasPayment) return `/join/status/${o.token}`;
  return null;
}

/** 250 → "250.00" (Latin digits, two decimals, like a card statement). */
export const formatAmount = (sar: number) => sar.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "0551234567" → "•• 67" for the bank-verification message; null if there is no usable number. */
export function maskPhone(phone: string | null): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.length >= 4 ? `•• ${d.slice(-2)}` : null;
}

/** Test cards shown pre-filled in the demo. They are display-only: never real, never sent anywhere. */
export const TEST_CARDS = {
  mada: { number: "4464 0400 0000 0007", last4: "0007" },
  card: { number: "4242 4242 4242 4242", last4: "4242" },
} as const;
