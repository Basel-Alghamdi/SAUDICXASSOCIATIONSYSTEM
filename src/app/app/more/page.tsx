import type { Metadata } from "next";
import Link from "next/link";
import { canSeeMembers, requireStaff, ROLE_LABELS } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { NavIcon, type NavIconName } from "@/components/icons";
import { signOut } from "@/app/login/actions";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("المزيد") };
}

export default async function MorePage() {
  const staff = await requireStaff("/app/more");
  const admin = staff.role === "admin";
  const { t } = await getI18n();
  const links = [
    { href: "/app", label: "مدار", icon: "madar" },
    ...(canSeeMembers(staff) ? [{ href: "/app/dashboard", label: "لوحة البيانات", icon: "dashboard" }] : []),
    ...(canSeeMembers(staff) ? [{ href: "/app/members", label: "الأعضاء", icon: "members" }] : []),
    ...(canSeeMembers(staff) ? [{ href: "/app/monitoring", label: "مراقبة الأعضاء", icon: "monitoring" }] : []),
    { href: "/app/events", label: "الفعاليات", icon: "events" },
    ...(["admin", "board", "finance"].includes(staff.role) ? [{ href: "/app/applications", label: "طلبات العضوية", icon: "applications" }] : []),
    ...(admin ? [{ href: "/app/tickets", label: "طلبات التطوير", icon: "tickets" }] : []),
    { href: "/app/tickets/mine", label: "طلباتي", icon: "mine" },
    { href: "/app/tickets/new", label: "طلب جديد", icon: "new" },
    ...(admin
      ? [
          { href: "/app/campaigns", label: "الحملات والإشعارات", icon: "campaigns" },
          { href: "/app/settings/plans", label: "العضويات والخطط", icon: "plans" },
          { href: "/app/settings/certificate", label: "قالب الشهادة", icon: "certificate" },
          { href: "/app/audit", label: "سجل الإجراءات", icon: "audit" },
        ]
      : []),
    { href: "/join", label: "صفحة العضوية العامة", icon: "web" },
    { href: "/events", label: "صفحة الفعاليات العامة", icon: "ticket" },
  ];
  return (
    <div>
      <PageHeader title={t("المزيد")} subtitle={`${staff.fullName} · ${t(ROLE_LABELS[staff.role])}`} />
      <ul className="grid grid-cols-2 gap-3">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white p-3 text-center font-medium shadow-sm active:scale-[.98]">
              <NavIcon name={l.icon as NavIconName} className="size-6 text-brand-300" />
              {t(l.label)}
            </Link>
          </li>
        ))}
      </ul>
      <form action={signOut} className="mt-6">
        <button className="min-h-12 w-full rounded-xl border border-slate-300 bg-white font-semibold text-slate-700">{t("تسجيل الخروج")}</button>
      </form>
    </div>
  );
}
