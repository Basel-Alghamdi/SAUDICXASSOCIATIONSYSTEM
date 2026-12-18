import Link from "next/link";
import { canSeeMembers, requireStaff, ROLE_LABELS } from "@/lib/auth";
import { anyMock } from "@/lib/integrations/mode";
import { countByStatus } from "@/features/tickets/repo";
import { adminDb } from "@/lib/supabase/admin";
import { BottomNav, SideNav, type NavItem } from "@/components/AppNav";
import { Logo, MockBadge, btn } from "@/components/ui";
import { signOut } from "@/app/login/actions";
import { VoiceAssistant } from "@/features/voice/VoiceAssistant";
import { env } from "@/lib/env";
import { AnnouncementBanner } from "@/components/AnnouncementBanner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { activeAnnouncements } from "@/features/campaigns/service";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff("/app");
  const admin = staff.role === "admin";
  const pending = admin ? await countByStatus(["awaiting_approval"]) : 0;
  const reviewsAccess = ["admin", "board", "finance"].includes(staff.role);
  const pendingApplications = reviewsAccess
    ? ((await adminDb().from("applications").select("id", { count: "exact", head: true }).in("status", staff.role === "board" ? ["awaiting_board"] : ["submitted", "under_review", "awaiting_board"])).count ?? 0)
    : 0;

  const announcements = await activeAnnouncements();
  const items: NavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "home" as const, exact: true },
    ...(canSeeMembers(staff) ? [{ href: "/app/dashboard", label: "لوحة البيانات", icon: "dashboard" as const }] : []),
    ...(canSeeMembers(staff) ? [{ href: "/app/members", label: "الأعضاء", icon: "members" as const }] : []),
    ...(canSeeMembers(staff) ? [{ href: "/app/monitoring", label: "مراقبة الأعضاء", icon: "monitoring" as const }] : []),
    { href: "/app/events", label: "الفعاليات", icon: "events" as const },
    ...(reviewsAccess ? [{ href: "/app/applications", label: "طلبات العضوية", icon: "applications" as const, badge: pendingApplications }] : []),
    ...(admin ? [{ href: "/app/tickets", label: "طلبات التطوير", icon: "tickets" as const, badge: pending }] : []),
    { href: "/app/tickets/mine", label: "طلباتي", icon: "mine" as const },
    ...(admin
      ? [
          { href: "/app/campaigns", label: "الحملات والإشعارات", icon: "campaigns" as const },
          { href: "/app/settings/plans", label: "العضويات والخطط", icon: "plans" as const },
          { href: "/app/settings/certificate", label: "قالب الشهادة", icon: "certificate" as const },
          { href: "/app/audit", label: "سجل الإجراءات", icon: "audit" as const },
        ]
      : []),
  ];
  // Mobile bottom bar: at most 5 slots; the rest live under «المزيد».
  const PRIORITY = ["/app", "/app/tickets", "/app/dashboard", "/app/events", "/app/tickets/mine", "/app/members", "/app/applications"];
  const ranked = [...items].sort((a, b) => (PRIORITY.indexOf(a.href) + 1 || 99) - (PRIORITY.indexOf(b.href) + 1 || 99));
  const bottom: NavItem[] =
    items.length <= 5 ? items : [...ranked.slice(0, 4), { href: "/app/more", label: "المزيد", icon: "more" as const }];

  return (
    <div className="ds-glow min-h-dvh lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-y-auto border-e border-slate-200 bg-night-900 p-4 lg:flex">
        <Link href="/app" className="mb-6 flex items-center gap-2 px-3 pt-1">
          <Logo sub="جمعية تجربة العميل" />
        </Link>
        <SideNav items={items} />
        <div className="mt-auto border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between gap-2 px-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{staff.fullName}</p>
              <p className="text-sm text-slate-500">{ROLE_LABELS[staff.role]}</p>
            </div>
            <ThemeToggle />
          </div>
          {admin && anyMock() && <div className="mt-2 px-2"><MockBadge /></div>}
          <form action={signOut}>
            <button className={`${btn.ghost} mt-2 w-full`}>تسجيل الخروج</button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-night-900/95 px-4 py-2 backdrop-blur lg:hidden">
          <Link href="/app" className="flex items-center gap-2">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            {admin && anyMock() && <MockBadge />}
            <ThemeToggle />
            <form action={signOut}>
              <button className={btn.ghost} aria-label="تسجيل الخروج">خروج</button>
            </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-5 lg:px-10 lg:pb-12 lg:pt-8">
          {announcements.length > 0 && (
            <div className="mb-4">
              <AnnouncementBanner items={announcements.map((a) => ({ id: a.id, text: a.text, tone: a.tone, link_url: a.link_url }))} />
            </div>
          )}
          {children}
        </main>
      </div>
      <VoiceAssistant enabled={Boolean(env.elevenLabsApiKey() && env.elevenLabsAgentId())} userName={staff.fullName} userRole={ROLE_LABELS[staff.role]} />
      <BottomNav items={bottom} />
    </div>
  );
}
