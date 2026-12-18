import Link from "next/link";
import { canSeeMembers, requireStaff, ROLE_LABELS } from "@/lib/auth";
import { anyMock } from "@/lib/integrations/mode";
import { countByStatus } from "@/features/tickets/repo";
import { adminDb } from "@/lib/supabase/admin";
import { BottomNav, SideNav, type NavItem } from "@/components/AppNav";
import { MockBadge, btn } from "@/components/ui";
import { signOut } from "@/app/login/actions";
import { VoiceAssistant } from "@/features/voice/VoiceAssistant";
import { env } from "@/lib/env";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff("/app");
  const admin = staff.role === "admin";
  const pending = admin ? await countByStatus(["awaiting_approval"]) : 0;
  const reviewsAccess = ["admin", "board", "finance"].includes(staff.role);
  const pendingApplications = reviewsAccess
    ? ((await adminDb().from("applications").select("id", { count: "exact", head: true }).in("status", staff.role === "board" ? ["awaiting_board"] : ["submitted", "under_review", "awaiting_board"])).count ?? 0)
    : 0;

  const items: NavItem[] = [
    { href: "/app", label: "الرئيسية", icon: "🏠", exact: true },
    ...(canSeeMembers(staff) ? [{ href: "/app/members", label: "الأعضاء", icon: "👥" }] : []),
    ...(reviewsAccess ? [{ href: "/app/applications", label: "طلبات العضوية", icon: "🪪", badge: pendingApplications }] : []),
    ...(admin ? [{ href: "/app/tickets", label: "طلبات التطوير", icon: "✅", badge: pending }] : []),
    { href: "/app/tickets/mine", label: "طلباتي", icon: "📝" },
    ...(admin
      ? [
          { href: "/app/settings/plans", label: "العضويات والخطط", icon: "💳" },
          { href: "/app/audit", label: "سجل الإجراءات", icon: "📜" },
        ]
      : []),
  ];
  // Mobile bottom bar: at most 5 slots; the rest live under «المزيد».
  const bottom: NavItem[] =
    items.length <= 5 ? items : [...items.slice(0, 4), { href: "/app/more", label: "المزيد", icon: "☰" }];

  return (
    <div className="min-h-dvh lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-slate-200 bg-white p-4 lg:flex">
        <Link href="/app" className="mb-6 flex items-center gap-2 px-2">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand-700 text-xl font-bold text-white">م</span>
          <span>
            <span className="block font-bold">مدار</span>
            <span className="block text-xs text-slate-500">جمعية تجربة العميل</span>
          </span>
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
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur lg:hidden">
          <Link href="/app" className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand-700 text-lg font-bold text-white">م</span>
            <span className="font-bold">مدار</span>
          </Link>
          <div className="flex items-center gap-2">
            {admin && anyMock() && <MockBadge />}
            <form action={signOut}>
              <button className={btn.ghost} aria-label="تسجيل الخروج">خروج</button>
            </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>
      </div>
      <VoiceAssistant enabled={Boolean(env.elevenLabsApiKey() && env.elevenLabsAgentId())} userName={staff.fullName} userRole={ROLE_LABELS[staff.role]} />
      <BottomNav items={bottom} />
    </div>
  );
}
