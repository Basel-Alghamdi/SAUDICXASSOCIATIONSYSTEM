import type { Metadata } from "next";
import Link from "next/link";
import { Card, Logo } from "@/components/ui";
import { getCertificateByCode } from "@/features/events/service";
import { EVENT_KINDS } from "@/features/events/model";
import { certificateDate, hoursLabel } from "@/features/certificates/template";

export const metadata: Metadata = { title: "التحقق من شهادة", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const cert = await getCertificateByCode(code.toUpperCase());
  return (
    <main className="ds-glow flex min-h-dvh flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center"><Link href="/"><Logo sub="جمعية تجربة العميل" /></Link></div>
        {cert ? (
          <Card>
            <p className="flex items-center gap-2 text-2xl font-black text-mint-300"><span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-mint-300 text-ink">✓</span> شهادة صحيحة</p>
            <dl className="mt-5 space-y-3">
              {[
                ["الاسم", cert.recipient_name],
                ["البرنامج", `${EVENT_KINDS[cert.kind]}: ${cert.program_title}`],
                ["ساعات التطوير المهني", hoursLabel(cert.cpd_hours)],
                ["التاريخ", certificateDate(cert.event_date)],
                ["الرقم التسلسلي", cert.serial],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-night-700 pb-2">
                  <dt className="text-mist">{k}</dt>
                  <dd className="text-end font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            {cert.is_demo && <p className="mt-4 text-sm text-violet-300">شهادة من بيانات تجريبية للعرض.</p>}
            <a href={`/verify/${cert.verify_code}/pdf`} className="mt-5 block text-center text-cyan-300 underline">تحميل الشهادة (PDF)</a>
          </Card>
        ) : (
          <Card>
            <p className="text-2xl font-black text-coral-400">✗ لم نجد شهادة بهذا الرمز</p>
            <p className="mt-2 text-mist">تأكد من الرابط أو الرمز المطبوع على الشهادة.</p>
          </Card>
        )}
      </div>
    </main>
  );
}
