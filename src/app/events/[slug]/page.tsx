import { Award, CalendarDays, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, Eyebrow } from "@/components/ui";
import { getEventBySlug } from "@/features/events/service";
import { AUDIENCES, EVENT_KINDS, EVENT_MODES, formatEventDate, registrationBlocker } from "@/features/events/model";
import { RegisterForm } from "./RegisterForm";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const ev = await getEventBySlug((await params).slug);
  return { title: ev?.title ?? "فعالية" };
}

export default async function PublicEventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = await getEventBySlug(slug);
  if (!ev) notFound();
  const blocker = registrationBlocker(ev);
  return (
    <>
      <Eyebrow>{EVENT_KINDS[ev.kind]} · {AUDIENCES[ev.audience]}</Eyebrow>
      <h1 className="text-3xl font-black leading-tight">{ev.title}</h1>
      <ul className="mt-3 space-y-1 text-mist">
        <li><CalendarDays aria-hidden className="inline size-4 align-[-2px] text-mist" strokeWidth={1.75} /> {formatEventDate(ev.starts_at)}</li>
        <li><MapPin aria-hidden className="inline size-4 align-[-2px] text-mist" strokeWidth={1.75} /> {ev.mode === "online" ? `${EVENT_MODES.online} (يصلك الرابط بعد التأكيد)` : ev.location}</li>
        {ev.cpd_hours > 0 && <li><Award aria-hidden className="inline size-4 align-[-2px] text-mist" strokeWidth={1.75} /> {ev.cpd_hours} ساعة تطوير مهني، مع شهادة حضور</li>}
      </ul>
      {ev.description && <p className="mt-4 whitespace-pre-line leading-relaxed">{ev.description}</p>}
      <Card className="mt-6">
        <h2 className="mb-4 text-xl font-black">التسجيل</h2>
        {blocker ? <p className="rounded-2xl bg-amber-50 p-4 text-amber-900">{blocker}</p> : <RegisterForm slug={ev.slug} membersOnly={ev.audience === "members"} />}
      </Card>
      <p className="mt-4 text-center text-sm">
        <a href={`/events/${ev.slug}/ics`} className="text-cyan-300 underline"><CalendarDays aria-hidden className="inline size-4 align-[-2px] text-mist" strokeWidth={1.75} /> أضف للتقويم</a>
      </p>
    </>
  );
}
