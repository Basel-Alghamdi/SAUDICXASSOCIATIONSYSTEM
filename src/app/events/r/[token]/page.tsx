import { CalendarDays, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Eyebrow } from "@/components/ui";
import { getRegistrationByToken } from "@/features/events/service";
import { REG_STATUS, formatEventDate, placeLabel } from "@/features/events/model";

export const metadata: Metadata = { title: "تذكرتك", robots: { index: false } };
export const dynamic = "force-dynamic";

const MESSAGE: Record<string, string> = {
  pending: "استلمنا تسجيلك. بنراجعه ونرسل لك التأكيد على الإيميل.",
  accepted: "تم تأكيد تسجيلك. اعرض رمز الدخول هذا عند الوصول.",
  waitlisted: "اكتمل العدد، وأنت في قائمة الانتظار. بنبلغك أول ما يتوفر مقعد.",
  declined: "نعتذر، ما قدرنا نأكد تسجيلك هذه المرة.",
  cancelled: "تم إلغاء التسجيل.",
};

export default async function TicketPage({ params }: { params: Promise<{ token: string }> }) {
  const found = await getRegistrationByToken("public_token", (await params).token);
  if (!found) notFound();
  const { reg, event } = found;
  const accepted = reg.status === "accepted";
  return (
    <>
      <Eyebrow>تذكرة الفعالية</Eyebrow>
      <h1 className="text-2xl font-black">{event.title}</h1>
      <p className="mt-1 text-mist"><CalendarDays aria-hidden className="inline size-4 align-[-2px] text-mist" strokeWidth={1.75} /> {formatEventDate(event.starts_at)}</p>
      <p className="text-mist"><MapPin aria-hidden className="inline size-4 align-[-2px] text-mist" strokeWidth={1.75} /> {accepted ? placeLabel(event) : event.mode === "online" ? "عن بُعد" : event.location}</p>
      <Card className="mt-5 text-center">
        <p className="text-lg font-black">{reg.name}</p>
        <p className="mt-1 inline-block rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-300 ring-1 ring-inset ring-brand-200">{REG_STATUS[reg.status].label}</p>
        <p className="mt-3 text-mist">{MESSAGE[reg.status]}</p>
        {accepted && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/events/qr/${reg.checkin_token}`} alt="رمز الدخول" width={240} height={240} className="mx-auto mt-4 rounded-3xl bg-paper p-3" />
            {reg.checked_in_at && <p className="mt-3 font-semibold text-mint-300">✓ تم تسجيل حضورك</p>}
          </>
        )}
      </Card>
      <div className="mt-4 flex flex-wrap justify-center gap-4 text-sm">
        <a href={`/events/${event.slug}/ics`} className="text-cyan-300 underline"><CalendarDays aria-hidden className="inline size-4 align-[-2px] text-mist" strokeWidth={1.75} /> أضف للتقويم</a>
        <Link href="/events" className="text-cyan-300 underline">فعاليات أخرى</Link>
      </div>
    </>
  );
}
