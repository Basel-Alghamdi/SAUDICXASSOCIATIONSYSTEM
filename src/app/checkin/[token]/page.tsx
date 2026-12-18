import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { Card, Eyebrow, Logo, btn } from "@/components/ui";
import { getRegistrationByToken } from "@/features/events/service";
import { REG_STATUS } from "@/features/events/model";
import { checkInAction } from "./actions";

export const metadata: Metadata = { title: "تسجيل الحضور", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Opened by scanning an attendee's QR with the staff member's phone camera. */
export default async function CheckinPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ done?: string }> }) {
  const { token } = await params;
  const { done } = await searchParams;
  await requireStaff(`/checkin/${token}`);
  const found = await getRegistrationByToken("checkin_token", token);
  if (!found) notFound();
  const { reg, event } = found;
  return (
    <main className="ds-glow flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center"><Logo /></div>
        <Card className="text-center">
          <Eyebrow>تسجيل الحضور</Eyebrow>
          <p className="text-sm text-mist">{event.title}</p>
          <p className="mt-3 text-2xl font-black">{reg.name}</p>
          <p className="ltr text-sm text-mist">{reg.email}</p>
          {reg.checked_in_at ? (
            <p className="mt-5 rounded-2xl bg-emerald-50 p-4 text-lg font-black text-emerald-900">{done ? "✓ تم تسجيل الحضور" : "✓ مسجّل حضوره مسبقاً"}</p>
          ) : reg.status !== "accepted" ? (
            <p className="mt-5 rounded-2xl bg-rose-50 p-4 text-rose-800">غير مقبول في هذه الفعالية ({REG_STATUS[reg.status].label}).</p>
          ) : (
            <form action={checkInAction} className="mt-5">
              <input type="hidden" name="token" value={token} />
              <button className={`${btn.primary} min-h-16 w-full text-xl`}>تأكيد الحضور</button>
            </form>
          )}
          <Link href={`/app/events/${event.id}`} className="mt-4 inline-block text-sm text-cyan-300 underline">قائمة الحضور</Link>
        </Card>
      </div>
    </main>
  );
}
