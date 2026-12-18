import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPlan } from "@/features/membership/service";
import { CX_EXPERIENCE, GENDERS, LINKEDIN_REQUIRED, ORG_SIZES, SECTORS } from "@/features/membership/journey";
import { ApplyForm } from "./ApplyForm";

export const metadata: Metadata = { title: "طلب عضوية" };
export const dynamic = "force-dynamic";

const INDIVIDUAL = [
  { name: "full_name", label: "الاسم الكامل", placeholder: "الاسم الأول واسم العائلة" },
  { name: "name_en", label: "الاسم بالإنجليزية", dir: "ltr" as const, optional: true },
  { name: "national_id", label: "رقم الهوية أو الإقامة", dir: "ltr" as const, inputMode: "numeric" as const, placeholder: "1XXXXXXXXX" },
  { name: "birth_date", label: "تاريخ الميلاد", type: "date", dir: "ltr" as const },
  { name: "gender", label: "الجنس", options: GENDERS, optional: true },
  { name: "email", label: "البريد الإلكتروني", type: "email", dir: "ltr" as const, inputMode: "email" as const },
  { name: "phone", label: "رقم الجوال", type: "tel", dir: "ltr" as const, inputMode: "tel" as const, placeholder: "05XXXXXXXX" },
  { name: "city", label: "المدينة" },
  { name: "job_title", label: "المسمى الوظيفي" },
  { name: "employer", label: "جهة العمل" },
  { name: "sector", label: "القطاع", options: SECTORS },
  { name: "cx_experience", label: "سنوات الخبرة في تجربة العميل", options: CX_EXPERIENCE },
  { name: "linkedin", label: "رابط لينكدإن", dir: "ltr" as const, optional: true },
  { name: "motivation", label: "لماذا تودّ الانضمام؟", textarea: true, optional: true },
];

const ORGANIZATION = [
  { name: "org_name", label: "اسم المنشأة" },
  { name: "cr_number", label: "الرقم الموحد للمنشأة", dir: "ltr" as const, inputMode: "numeric" as const, placeholder: "7XXXXXXXXX" },
  { name: "sector", label: "القطاع", options: SECTORS },
  { name: "city", label: "المدينة" },
  { name: "employees", label: "عدد الموظفين", options: ORG_SIZES },
  { name: "contact_name", label: "اسم مسؤول التواصل" },
  { name: "contact_title", label: "منصب مسؤول التواصل" },
  { name: "email", label: "البريد الإلكتروني", type: "email", dir: "ltr" as const, inputMode: "email" as const },
  { name: "phone", label: "رقم الجوال", type: "tel", dir: "ltr" as const, inputMode: "tel" as const, placeholder: "05XXXXXXXX" },
  { name: "motivation", label: "ما الذي تتطلعون إليه من العضوية؟", textarea: true, optional: true },
];

export default async function ApplyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const plan = await getPlan({ code: code.toUpperCase() });
  if (!plan || !plan.active) notFound();
  return (
    <div className="mx-auto max-w-xl">
      <Link href="/join" className="mb-3 inline-flex min-h-11 items-center text-cyan-300 hover:underline">→ العضويات</Link>
      <h1 className="text-2xl font-bold">طلب عضوية {plan.name_ar}</h1>
      <p className="mt-1 text-slate-600">
        {plan.price_sar === null ? "الرسوم حسب الاتفاق" : `الرسوم: ${plan.price_sar.toLocaleString("ar-SA-u-nu-latn")} ريال سنوياً`}
        {plan.requires_board_approval ? " · تتطلب موافقة مجلس الإدارة" : ""}
      </p>
      <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <ApplyForm
          planCode={plan.code}
          newsletter={plan.kind !== "organization"}
          fields={
            plan.kind === "organization"
              ? ORGANIZATION
              : LINKEDIN_REQUIRED.has(plan.code)
                ? INDIVIDUAL.map((f) => (f.name === "linkedin" ? { ...f, optional: false, placeholder: "linkedin.com/in/…" } : f))
                : INDIVIDUAL
          }
        />
      </div>
    </div>
  );
}
