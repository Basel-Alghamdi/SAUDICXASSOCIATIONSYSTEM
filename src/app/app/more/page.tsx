import type { Metadata } from "next";
import Link from "next/link";
import { canSeeMembers, requireStaff, ROLE_LABELS } from "@/lib/auth";
import { ChevronLeft } from "lucide-react";
import { PageHeader, btn } from "@/components/ui";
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
          { href: "/app/settings/certificate/member-card", label: "قالب المنتسب", icon: "certificate" },
          { href: "/app/audit", label: "سجل الإجراءات", icon: "audit" },
        ]
      : []),
    { href: "/join", label: "صفحة العضوية العامة", icon: "web" },
    { href: "/events", label: "صفحة الفعاليات العامة", icon: "ticket" },
  ];
  return (
    <div>
      <PageHeader title={t("المزيد")} subtitle={`${staff.fullName} · ${t(ROLE_LABELS[staff.role])}`} />
      <ul className="card max-w-2xl divide-y divide-line overflow-hidden">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-hover">
              <NavIcon name={l.icon as NavIconName} className="size-[18px] shrink-0 text-fg-2" />
              <span className="min-w-0 flex-1 truncate">{t(l.label)}</span>
              <ChevronLeft aria-hidden className="size-4 shrink-0 text-fg-3 [&:dir(ltr)]:-scale-x-100" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
      <form action={signOut} className="mt-6">
        <button className={btn.secondary}>{t("تسجيل الخروج")}</button>
      </form>
    </div>
  );
}
