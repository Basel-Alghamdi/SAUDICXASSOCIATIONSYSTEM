import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./pipeline", () => ({ tick: vi.fn() }));
vi.mock("./service", () => ({ proceedAfterApproval: vi.fn(), triageTicket: vi.fn() }));

const { shouldRunWorker } = await import("./worker");

describe("worker placement", () => {
  it("runs on the production instance", () => {
    expect(shouldRunWorker("https://madar.up.railway.app", "https://madar.up.railway.app/")).toBe(true);
  });
  it("does not run on a laptop that shares the production database", () => {
    expect(shouldRunWorker("http://localhost:3000", "https://madar.up.railway.app")).toBe(false);
  });
  it("runs in a pure local demo without a production URL", () => {
    expect(shouldRunWorker("http://localhost:3000", undefined)).toBe(true);
  });
});
