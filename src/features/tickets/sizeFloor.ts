import type { TicketSize } from "./state";

// Deterministic size floor: code can only RAISE the AI's size, never lower it.
// Anything touching these areas is "sensitive" and goes through code-owner review.
const SENSITIVE_PATTERNS: { area: string; re: RegExp }[] = [
  { area: "payments", re: /payment|\btap\b|checkout|invoice|refund|دفع|سداد|الدفع|بوابة|فاتور|استرداد/i },
  { area: "auth", re: /\blogin\b|log ?in|sign ?in|\bauth|password|session|permission|\broles?\b|\brls\b|تسجيل الدخول|الدخول|كلمة المرور|كلمة السر|صلاحي|أدوار|الأدوار|دور المستخدم/i },
  // Schema changes only. Reading or displaying existing tables (a list, a count) is not sensitive.
  { area: "database", re: /schema|migration|create table|alter table|new table|drop table|(add|new|drop|rename)( a)? column|\bddl\b|جدول جديد|جداول جديدة|إنشاء جدول|عمود جديد|أعمدة جديدة|قاعدة البيانات|قاعدة بيانات|هيكل البيانات/i },
  { area: "delete", re: /\bdelete\b|\bremove all\b|\bdrop\b|truncate|حذف|احذف|مسح|امسح|إزالة/i },
  { area: "secrets", re: /secret|api[ _-]?key|\btoken\b|credential|\.env|مفتاح|مفاتيح|سري|كلمات السر/i },
  { area: "repo-guardrails", re: /\.github|workflow|claude\.md|codeowners|\bci\b/i },
  { area: "tickets-module", re: /طلبات التطوير|features\/tickets|lib\/integrations|webhook|audit[._ ]?log|lib\/audit|proxy\.ts|middleware\.ts|سجل الإجراءات/i },
];

const RANK: Record<TicketSize, number> = { settings: 0, small: 1, sensitive: 2 };

export function maxSize(a: TicketSize, b: TicketSize): TicketSize {
  return RANK[a] >= RANK[b] ? a : b;
}

/** Areas that force the ticket to "sensitive", found in the given texts. */
export function sensitiveAreas(...texts: (string | null | undefined)[]): string[] {
  const haystack = texts.filter(Boolean).join("\n");
  return SENSITIVE_PATTERNS.filter((p) => p.re.test(haystack)).map((p) => p.area);
}

export function applySizeFloor(
  aiSize: TicketSize,
  ...texts: (string | null | undefined)[]
): { size: TicketSize; raisedBecause: string[] } {
  const areas = sensitiveAreas(...texts);
  if (areas.length === 0) return { size: aiSize, raisedBecause: [] };
  const size = maxSize(aiSize, "sensitive");
  return { size, raisedBecause: size === aiSize ? [] : areas };
}
