import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TEST_CARDS, checkoutRedirect, formatAmount, maskPhone } from "./checkout";

const T = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";

describe("demo checkout", () => {
  it("is only for demo mode: real payments go back to the pay page (and on to the provider)", () => {
    expect(checkoutRedirect({ mode: "tap", token: T, status: "awaiting_payment", hasPayment: true })).toBe(`/join/pay/${T}`);
  });
  it("sends paid, rejected or unfinished applications to their status page", () => {
    expect(checkoutRedirect({ mode: "mock", token: T, status: "active", hasPayment: true })).toBe(`/join/status/${T}`);
    expect(checkoutRedirect({ mode: "mock", token: T, status: "awaiting_payment", hasPayment: false })).toBe(`/join/status/${T}`);
  });
  it("shows the checkout for an application awaiting payment", () => {
    expect(checkoutRedirect({ mode: "mock", token: T, status: "awaiting_payment", hasPayment: true })).toBeNull();
  });
  it("formats the amount like a card statement", () => {
    expect(formatAmount(250)).toBe("250.00");
    expect(formatAmount(1500.5)).toBe("1,500.50");
  });
  it("masks the phone for the bank-verification message", () => {
    expect(maskPhone("0551234567")).toBe("•• 67");
    expect(maskPhone(null)).toBeNull();
    expect(maskPhone("12")).toBeNull();
  });
  it("shows only well-known test card numbers", () => {
    expect(TEST_CARDS.card.number.replace(/ /g, "")).toBe("4242424242424242");
    expect(TEST_CARDS.mada.number.endsWith(TEST_CARDS.mada.last4)).toBe(true);
  });
  it("never sends card fields anywhere: they have no name and are read-only", () => {
    const ui = readFileSync(path.join(__dirname, "MockCheckout.tsx"), "utf8");
    expect(ui).not.toMatch(/<form/);
    const inputs = [...ui.matchAll(/<input[\s\S]*?\/>/g)].map((m) => m[0]);
    for (const i of inputs.filter((i) => !i.includes('type="radio"'))) {
      expect(i).toContain("readOnly");
      expect(i).not.toMatch(/\bname=/);
    }
  });
});
