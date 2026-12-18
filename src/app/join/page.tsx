import type { Metadata } from "next";
import Link from "next/link";
import { adminDb } from "@/lib/supabase/admin";
import { btn } from "@/components/ui";

export const metadata: Metadata = { title: "العضوية" };
export const dynamic = "force-dynamic";

type PlanRow = { code: string; name_ar: string; kind: string; price_sar: number | null; benefits: string[]; requires_board_approval: boolean };

function PlanCard({ p }: { p: PlanRow }) {
  return (
    <li className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-xl font-bold">{p.name_ar}</h3>
      <p className="mt-1 text-2xl font-bold text-brand-700">
        {p.price_sar === null ? "حسب الاتفاق" : <>{Number(p.price_sar).toLocaleString("ar-SA-u-nu-latn")} <span className="text-base font-medium">ريال / سنة</span></>}
      </p>
      <ul className="mt-3 flex-1 space-y-1 text-slate-700">
        {(p.benefits ?? []).map((b) => (
          <li key={b} className="flex gap-2"><span aria-hidden className="text-brand-600">✓</span>{b}</li>
        ))}
      </ul>
      {p.requires_board_approval && <p className="mt-2 text-sm text-slate-500">تتطلب موافقة مجلس الإدارة.</p>}
      <Link href={`/join/apply/${p.code}`} className={`${btn.primary} mt-4 w-full`}>قدّم الآن</Link>
    </li>
  );
}

export default async function JoinPage() {
  const { data } = await adminDb()
    .from("membership_plans")
    .select("code, name_ar, kind, price_sar, benefits, requires_board_approval")
    .eq("active", true)
    .order("sort");
  const plans = (data ?? []) as PlanRow[];
  return (
    <div>
      <h1 className="text-2xl font-bold">انضم إلى جمعية تجربة العميل</h1>
      <p className="mt-1 text-slate-600">اختر العضوية المناسبة لك أو لمنشأتك، وقدّم طلبك خلال دقيقتين.</p>
      <h2 className="mb-3 mt-6 text-lg font-bold">عضويات الأفراد</h2>
      <ul className="grid gap-4 sm:grid-cols-2">{plans.filter((p) => p.kind === "individual").map((p) => <PlanCard key={p.code} p={p} />)}</ul>
      <h2 className="mb-3 mt-8 text-lg font-bold">عضويات المنشآت</h2>
      <ul className="grid gap-4 sm:grid-cols-2">{plans.filter((p) => p.kind === "organization").map((p) => <PlanCard key={p.code} p={p} />)}</ul>
    </div>
  );
}
