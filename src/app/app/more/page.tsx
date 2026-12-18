import type { Metadata } from "next";
import Link from "next/link";
import { canSeeMembers, requireStaff, ROLE_LABELS } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { signOut } from "@/app/login/actions";

export const metadata: Metadata = { title: "المزيد" };

export default async function MorePage() {
  const staff = await requireStaff("/app/more");
  const admin = staff.role === "admin";
  const links = [
    { href: "/app", label: "الرئيسية", icon: "🏠" },
    ...(canSeeMembers(staff) ? [{ href: "/app/dashboard", label: "لوحة البيانات", icon: "📊" }] : []),
    ...(canSeeMembers(staff) ? [{ href: "/app/members", label: "الأعضاء", icon: "👥" }] : []),
    ...(canSeeMembers(staff) ? [{ href: "/app/monitoring", label: "مراقبة الأعضاء", icon: "📡" }] : []),
    { href: "/app/events", label: "الفعاليات", icon: "📅" },
    ...(["admin", "board", "finance"].includes(staff.role) ? [{ href: "/app/applications", label: "طلبات العضوية", icon: "🪪" }] : []),
    ...(admin ? [{ href: "/app/tickets", label: "طلبات التطوير", icon: "✅" }] : []),
    { href: "/app/tickets/mine", label: "طلباتي", icon: "📝" },
    { href: "/app/tickets/new", label: "طلب جديد", icon: "➕" },
    ...(admin
      ? [
          { href: "/app/campaigns", label: "الحملات والإشعارات", icon: "📣" },
          { href: "/app/settings/plans", label: "العضويات والخطط", icon: "💳" },
          { href: "/app/settings/certificate", label: "قالب الشهادة", icon: "🎓" },
          { href: "/app/audit", label: "سجل الإجراءات", icon: "📜" },
        ]
      : []),
    { href: "/join", label: "صفحة العضوية العامة", icon: "🌐" },
    { href: "/events", label: "صفحة الفعاليات العامة", icon: "🎟️" },
  ];
  return (
    <div>
      <PageHeader title="المزيد" subtitle={`${staff.fullName} · ${ROLE_LABELS[staff.role]}`} />
      <ul className="grid grid-cols-2 gap-3">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white p-3 text-center font-semibold shadow-sm active:scale-[.98]">
              <span aria-hidden className="text-2xl">{l.icon}</span>
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
      <form action={signOut} className="mt-6">
        <button className="min-h-12 w-full rounded-xl border border-slate-300 bg-white font-semibold text-slate-700">تسجيل الخروج</button>
      </form>
    </div>
  );
}
