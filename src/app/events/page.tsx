import { MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Eyebrow } from "@/components/ui";
import { upcomingPublicEvents } from "@/features/events/service";
import { AUDIENCES, EVENT_KINDS, formatEventDate, placeLabel } from "@/features/events/model";

export const metadata: Metadata = { title: "الفعاليات القادمة" };
export const dynamic = "force-dynamic";

export default async function PublicEventsPage() {
  const events = await upcomingPublicEvents();
  return (
    <>
      <Eyebrow>جمعية تجربة العميل</Eyebrow>
      <h1 className="text-3xl font-black">الفعاليات القادمة</h1>
      <p className="mt-1 text-mist">برامج وورش وجلسات حوارية في تجربة العميل. سجّل بضغطة.</p>
      <ul className="mt-6 space-y-3">
        {events.length === 0 && <EmptyState title="ما فيه فعاليات قادمة حالياً." />}
        {events.map((e) => (
          <li key={e.id}>
            <Link href={`/events/${e.slug}`} className="block rounded-3xl border border-night-700 bg-night-900/90 p-5 transition hover:border-cyan-300">
              <p className="text-sm text-violet-300">{EVENT_KINDS[e.kind]} · {AUDIENCES[e.audience]}</p>
              <p className="mt-1 text-xl font-black">{e.title}</p>
              <p className="mt-1 text-mist">{formatEventDate(e.starts_at)}</p>
              <p className="text-sm text-mist"><MapPin aria-hidden className="inline size-4 align-[-2px] text-mist" strokeWidth={1.75} /> {placeLabel({ ...e, online_url: null })}</p>
              <p className="mt-2 text-sm font-semibold text-cyan-300">{e.registration_open ? "التسجيل مفتوح ←" : "التسجيل مغلق"}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
