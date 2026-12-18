import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans_Arabic } from "next/font/google";
import Link from "next/link";
import { canSeeMembers, requireStaff, ROLE_LABELS } from "@/lib/auth";
import { anyMock } from "@/lib/integrations/mode";
import { countByStatus } from "@/features/tickets/repo";
import { adminDb } from "@/lib/supabase/admin";
import { BottomNav, SideNav, type NavItem } from "@/components/AppNav";
import { Logo, MockBadge } from "@/components/ui";
import { VoiceAssistant } from "@/features/voice/VoiceAssistant";
import { MadarProvider } from "@/features/voice/MadarProvider";
import { DriverOverlay } from "@/features/voice/driver/Overlay";
import { PageTracker } from "@/components/PageTracker";
import { env } from "@/lib/env";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { ProfileMenu } from "@/components/ProfileCard";
import { activeAnnouncements } from "@/features/campaigns/service";
import { getI18n } from "@/lib/i18n/server";
import { LocaleProvider } from "@/lib/i18n/client";
import { dirOf } from "@/lib/i18n";

// Design v2: one family (IBM Plex Sans Arabic); IDs and codes in IBM Plex Mono.
const plex = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-plex", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  // Same as the root layout's template, in the chosen language.
  return { title: { template: `%s · ${t("جمعية تجربة العميل")}`, default: t("جمعية تجربة العميل") } };
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff("/app");
  const admin = staff.role === "admin";
  const pending = admin ? await countByStatus(["awaiting_approval"]) : 0;
  const reviewsAccess = ["admin", "board", "finance"].includes(staff.role);
  const pendingApplications = reviewsAccess
    ? ((await adminDb().from("applications").select("id", { count: "exact", head: true }).in("status", staff.role === "board" ? ["awaiting_board"] : ["submitted", "under_review", "awaiting_board"])).count ?? 0)
    : 0;

  const announcements = await activeAnnouncements();
  const members = canSeeMembers(staff);
  const { t, locale } = await getI18n();
  const nav = (list: NavItem[]) => list.map((i) => ({ ...i, label: t(i.label), group: i.group && t(i.group) }));
  const items: NavItem[] = [
    { href: "/app", label: "مدار", icon: "madar" as const, exact: true },
    ...(members ? [{ href: "/app/dashboard", label: "لوحة البيانات", icon: "dashboard" as const }] : []),
    ...(members ? [{ href: "/app/members", label: "الأعضاء", icon: "members" as const, group: "الأعضاء" }] : []),
    ...(members ? [{ href: "/app/monitoring", label: "مراقبة الأعضاء", icon: "monitoring" as const, group: "الأعضاء" }] : []),
    ...(reviewsAccess ? [{ href: "/app/applications", label: "طلبات العضوية", icon: "applications" as const, badge: pendingApplications, group: "الأعضاء" }] : []),
    { href: "/app/events", label: "الفعاليات", icon: "events" as const, group: "الفعاليات والتواصل" },
    ...(admin ? [{ href: "/app/campaigns", label: "الحملات والإشعارات", icon: "campaigns" as const, group: "الفعاليات والتواصل" }] : []),
    // New requests start from the «طلب جديد» button on these pages.
    ...(admin
      ? [{ href: "/app/tickets", label: "طلبات التطوير", icon: "tickets" as const, badge: pending, group: "تطوير المنصة" }]
      : [{ href: "/app/tickets/mine", label: "طلباتي", icon: "mine" as const, group: "تطوير المنصة" }]),
    ...(admin
      ? [
          { href: "/app/settings/plans", label: "العضويات والخطط", icon: "plans" as const, group: "الإعدادات" },
          { href: "/app/settings/certificate", label: "قالب الشهادة", icon: "certificate" as const, group: "الإعدادات", exact: true },
          { href: "/app/settings/certificate/member-card", label: "قالب المنتسب", icon: "certificate" as const, group: "الإعدادات" },
          { href: "/app/audit", label: "سجل الإجراءات", icon: "audit" as const, group: "الإعدادات" },
        ]
      : []),
  ];
  // Mobile bottom bar: at most 5 slots; the rest live under «المزيد».
  const PRIORITY = ["/app", "/app/tickets", "/app/dashboard", "/app/events", "/app/tickets/mine", "/app/members", "/app/applications"];
  const ranked = [...items].sort((a, b) => (PRIORITY.indexOf(a.href) + 1 || 99) - (PRIORITY.indexOf(b.href) + 1 || 99));
  const bottom: NavItem[] =
    items.length <= 5 ? items : [...ranked.slice(0, 4), { href: "/app/more", label: "المزيد", icon: "more" as const }];

  return (
    <LocaleProvider locale={locale}>
    <MadarProvider enabled={Boolean(env.elevenLabsApiKey() && env.elevenLabsAgentId())} userId={staff.userId} userName={staff.fullName} userRole={ROLE_LABELS[staff.role]}>
    <div lang={locale} dir={dirOf(locale)} className={`ds2 ${plex.variable} ${plexMono.variable} min-h-dvh lg:flex`}>
      <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 flex-col overflow-y-auto border-e border-line bg-surface px-3 pb-4 pt-5 lg:flex">
        <Link href="/app" className="mb-5 flex items-center gap-2 px-2.5">
          <Logo />
        </Link>
        <SideNav items={nav(items)} />
        <div className="mt-auto border-t border-line pt-3">
          <ProfileMenu variant="sidebar" name={staff.fullName} role={t(ROLE_LABELS[staff.role])} extra={admin && anyMock() ? <MockBadge locale={locale} /> : null} />
        </div>
      </aside>

      <div className="app-col flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line bg-surface px-4 py-2 lg:hidden">
          <Link href="/app" className="flex items-center gap-2">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            {admin && anyMock() && <MockBadge locale={locale} />}
            <ProfileMenu variant="header" name={staff.fullName} role={t(ROLE_LABELS[staff.role])} />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1184px] flex-1 px-4 pb-40 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          {announcements.length > 0 && (
            <div className="mb-4">
              <AnnouncementBanner items={announcements.map((a) => ({ id: a.id, text: a.text, tone: a.tone, link_url: a.link_url }))} />
            </div>
          )}
          {children}
        </main>
      </div>
      <PageTracker />
      <VoiceAssistant />
      <DriverOverlay />
      <BottomNav items={nav(bottom)} />
    </div>
    </MadarProvider>
    </LocaleProvider>
  );
}
