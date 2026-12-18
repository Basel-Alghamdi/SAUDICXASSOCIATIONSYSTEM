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
    { href: "/app", label: "الرئيسية", icon: "🏠", exact: true },
    ...(canSeeMembers(staff) ? [{ href: "/app/dashboard", label: "لوحة البيانات", icon: "📊" }] : []),
    ...(canSeeMembers(staff) ? [{ href: "/app/members", label: "الأعضاء", icon: "👥" }] : []),
    ...(canSeeMembers(staff) ? [{ href: "/app/monitoring", label: "مراقبة الأعضاء", icon: "📡" }] : []),
    { href: "/app/events", label: "الفعاليات", icon: "📅" },
    ...(reviewsAccess ? [{ href: "/app/applications", label: "طلبات العضوية", icon: "🪪", badge: pendingApplications }] : []),
    ...(admin ? [{ href: "/app/tickets", label: "طلبات التطوير", icon: "✅", badge: pending }] : []),
    { href: "/app/tickets/mine", label: "طلباتي", icon: "📝" },
    ...(admin
      ? [
          { href: "/app/campaigns", label: "الحملات والإشعارات", icon: "📣" },
          { href: "/app/settings/plans", label: "العضويات والخطط", icon: "💳" },
          { href: "/app/settings/certificate", label: "قالب الشهادة", icon: "🎓" },
          { href: "/app/audit", label: "سجل الإجراءات", icon: "📜" },
        ]
      : []),
  ];
  // Mobile bottom bar: at most 5 slots; the rest live under «المزيد».
  const PRIORITY = ["/app", "/app/tickets", "/app/dashboard", "/app/events", "/app/tickets/mine", "/app/members", "/app/applications"];
  const ranked = [...items].sort((a, b) => (PRIORITY.indexOf(a.href) + 1 || 99) - (PRIORITY.indexOf(b.href) + 1 || 99));
  const bottom: NavItem[] =
    items.length <= 5 ? items : [...ranked.slice(0, 4), { href: "/app/more", label: "المزيد", icon: "☰" }];

  return (
    <div className="ds-glow min-h-dvh lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-night-700 bg-night-950/80 p-4 backdrop-blur lg:flex">
        <Link href="/app" className="mb-6 flex items-center gap-2 px-2">
          <Logo sub="جمعية تجربة العميل" />
        </Link>
        <SideNav items={items} />
        <div className="mt-auto border-t border-slate-200 pt-4">
          <p className="px-2 font-medium">{staff.fullName}</p>
          <p className="px-2 text-sm text-slate-500">{ROLE_LABELS[staff.role]}</p>
          {admin && anyMock() && <div className="mt-2 px-2"><MockBadge /></div>}
          <form action={signOut}>
            <button className={`${btn.ghost} mt-2 w-full`}>تسجيل الخروج</button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-night-700 bg-night-950/85 px-4 py-2 backdrop-blur lg:hidden">
          <Link href="/app" className="flex items-center gap-2">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            {admin && anyMock() && <MockBadge />}
            <form action={signOut}>
              <button className={btn.ghost} aria-label="تسجيل الخروج">خروج</button>
            </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-10 lg:pt-8">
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
