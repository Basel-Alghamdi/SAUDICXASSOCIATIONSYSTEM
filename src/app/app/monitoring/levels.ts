import type { Level } from "@/features/monitoring/risk";

// Arabic keys (shown through t()); English in src/lib/i18n/en/v2monitoring.ts.
export const RISK_TITLE: Record<Level, string> = { high: "مخاطرة مرتفعة", medium: "مخاطرة متوسطة", low: "مخاطرة منخفضة" };
export const RISK_TONE: Record<Level, "danger" | "warning" | "success"> = { high: "danger", medium: "warning", low: "success" };
/** Fill of the probability bar: the level's status dot colour. */
export const RISK_FILL: Record<Level, string> = { high: "bg-danger-dot", medium: "bg-warning-dot", low: "bg-success-dot" };
