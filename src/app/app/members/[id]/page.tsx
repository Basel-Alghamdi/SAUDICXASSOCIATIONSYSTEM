import type { Metadata } from "next";
import { Award } from "lucide-react";
import { notFound } from "next/navigation";
import { requireMembersAccess } from "@/lib/auth";
import { adminDb } from "@/lib/supabase/admin";
import { BackLink, Card, formatDate, formatDateTime } from "@/components/ui";
import { riyadhToday } from "@/features/memberships/activeCount";
import { daysBetween, daysLeftLabel, type RegisterStatus } from "@/features/members/register";
import { DemoBadge, StatusBadge } from "@/features/members/ui";
import { certificatesForMember } from "@/features/events/service";
import { cpdHoursInYear, hoursLabel } from "@/features/certificates/template";
import Link from "next/link";

export const metadata: Metadata = { title: "تفاصيل العضو" };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAYMENT_STATUS: Record<string, string> = { pending: "بانتظار الدفع", paid: "مدفوع", failed: "فشل", refunded: "مسترد" };

function Row({ label, value, ltr }: { label: string; value: React.ReactNode; ltr?: boolean }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-2 last:border-0">
      <dt className="text-slate-500">{label}</dt>
      <dd className={ltr ? "ltr text-start font-medium" : "text-start font-medium"}>{value}</dd>
    </div>
  );
}

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  await requireMembersAccess(`/app/members/${id}`);
  const db = adminDb();
  const { data: reg } = await db.from("membership_register").select("*").eq("membership_id", id).maybeSingle();
  if (!reg) notFound();

  const [{ data: member }, { data: org }, { data: payments }, { data: history }] = await Promise.all([
    reg.member_id ? db.from("members").select("*").eq("id", reg.member_id).maybeSingle() : Promise.resolve({ data: null }),
    reg.organization_id ? db.from("organizations").select("*").eq("id", reg.organization_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("payments").select("id, amount_sar, status, provider, paid_at, created_at").eq("membership_id", id).order("created_at", { ascending: false }),
    db.from("audit_log").select("id, action, created_at").eq("entity", "memberships").eq("entity_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  const days = reg.ends_at ? daysBetween(riyadhToday(), reg.ends_at) : null;
  const certs = reg.member_id ? await certificatesForMember(reg.member_id) : [];
  const year = Number(riyadhToday().slice(0, 4));
  const cpdThisYear = cpdHoursInYear(certs, year);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <BackLink href="/app/members">الأعضاء</BackLink>

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold">{reg.holder_name}</h1>
            <p className="text-sm text-slate-500">
              <span className="ltr font-mono">{reg.membership_number}</span> · {reg.plan_name_ar}
              {reg.plan_kind === "organization" ? " · منشأة" : " · فرد"}
            </p>
          </div>
          <StatusBadge status={reg.register_status as RegisterStatus} />
        </div>
        {reg.is_demo && <p className="mt-3"><DemoBadge /></p>}
        {days !== null && (
          <p className={days <= 60 ? "mt-3 rounded-xl bg-amber-50 p-3 text-amber-900" : "mt-3 rounded-xl bg-slate-50 p-3 text-slate-700"}>
            {daysLeftLabel(days)} — تاريخ الانتهاء {formatDate(reg.ends_at)}
          </p>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">{org ? "بيانات المنشأة" : "بيانات العضو"}</h2>
        <dl>
          {org ? (
            <>
              <Row label="اسم المنشأة" value={org.name} />
              <Row label="السجل التجاري" value={org.cr_number} ltr />
              <Row label="القطاع" value={org.sector} />
              <Row label="المدينة" value={org.city} />
              <Row label="مسؤول التواصل" value={org.contact_name} />
              <Row label="البريد" value={org.contact_email} ltr />
              <Row label="الجوال" value={org.contact_phone} ltr />
            </>
          ) : (
            <>
              <Row label="الاسم" value={member?.full_name} />
              <Row label="المسمى الوظيفي" value={member?.job_title} />
              <Row label="المدينة" value={member?.city} />
              <Row label="البريد" value={member?.email} ltr />
              <Row label="الجوال" value={member?.phone} ltr />
            </>
          )}
        </dl>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">العضوية</h2>
        <dl>
          <Row label="نوع العضوية" value={reg.plan_name_ar} />
          <Row label="رقم العضوية" value={reg.membership_number} ltr />
          <Row label="تاريخ البداية" value={reg.starts_at ? formatDate(reg.starts_at) : null} />
          <Row label="تاريخ الانتهاء" value={reg.ends_at ? formatDate(reg.ends_at) : null} />
          <Row label="تذكيرات التجديد" value={reg.reminder_count ? `${reg.reminder_count} — آخرها ${formatDateTime(reg.last_reminder_at)}` : "لم يُرسل تذكير"} />
        </dl>
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">المدفوعات</h2>
        {(payments ?? []).length === 0 ? (
          <p className="text-slate-500">لا توجد مدفوعات.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {(payments ?? []).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                <span>{Number(p.amount_sar).toLocaleString("ar-SA-u-nu-latn")} ريال</span>
                <span className="text-sm text-slate-500">
                  {PAYMENT_STATUS[p.status] ?? p.status}
                  {p.paid_at ? ` · ${formatDate(p.paid_at)}` : ""}
                  {p.provider === "mock" ? " · دفع تجريبي" : p.provider === "demo" ? " · تجريبي" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {reg.member_id && (
        <Card>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-bold">الشهادات والتطوير المهني</h2>
            <div className="text-end">
              <p className="font-latin text-3xl font-black text-cyan-300">{cpdThisYear}</p>
              <p className="text-xs text-mist">ساعة CPD في {year}</p>
            </div>
          </div>
          {certs.length === 0 ? (
            <p className="mt-2 text-slate-500">ما فيه شهادات للحين.</p>
          ) : (
            <ul className="mt-3 divide-y divide-night-700">
              {certs.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{c.program_title}</span>
                    <span className="text-sm text-slate-500">{formatDate(c.event_date)} · {hoursLabel(Number(c.cpd_hours))}</span>
                  </span>
                  <Link href={`/verify/${c.verify_code}`} className="shrink-0 text-sm text-cyan-300 underline"><Award aria-hidden className="inline size-4 align-[-2px]" strokeWidth={1.75} /> الشهادة</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {(history ?? []).length > 0 && (
        <Card>
          <h2 className="mb-2 text-lg font-bold">السجل</h2>
          <ul className="space-y-1 text-sm">
            {(history ?? []).map((h) => (
              <li key={h.id} className="flex justify-between gap-3">
                <span className="ltr font-mono">{h.action}</span>
                <span className="text-slate-500">{formatDateTime(h.created_at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
