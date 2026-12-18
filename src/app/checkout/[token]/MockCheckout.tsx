"use client";

import Link from "next/link";
import { useId, useState, useTransition, type ReactNode } from "react";
import { ChevronDown, CreditCard, Info, Lock, ShieldCheck, Smartphone, X } from "lucide-react";
import { mockPayAction } from "@/app/join/actions";
import { cx } from "@/components/ui";
import { TEST_CARDS } from "./checkout";

type Method = "applepay" | "mada" | "card";
const METHODS: { id: Method; label: string; latin?: boolean; icon: ReactNode }[] = [
  { id: "applepay", label: "Apple Pay", latin: true, icon: <Smartphone aria-hidden className="size-4" strokeWidth={1.75} /> },
  { id: "mada", label: "مدى", icon: <CreditCard aria-hidden className="size-4" strokeWidth={1.75} /> },
  { id: "card", label: "بطاقة", icon: <CreditCard aria-hidden className="size-4" strokeWidth={1.75} /> },
];

/** A display-only card field: read-only and without a name, so nothing typed here could ever be submitted. */
function CardField({ label, value, className }: { label: string; value: string; className?: string }) {
  const id = useId();
  return (
    <div className={cx("px-3 py-2", className)}>
      <label htmlFor={id} className="block text-[10px] text-mist">{label}</label>
      <input id={id} readOnly value={value} dir="ltr" className="w-full bg-transparent text-right font-latin text-sm tracking-wider text-snow outline-none" />
    </div>
  );
}

type Item = { title: string; duration: string; holder: string };

/**
 * Demo-mode checkout: the same journey as the real hosted payment page (choose a method → card details →
 * bank verification → back to the association), ending in the same activation as a real payment.
 * No real card data is asked for or sent: the fields are a pre-filled test card.
 */
export function MockCheckout({ token, amount, item, phoneTail }: { token: string; amount: string; item: Item; phoneTail: string | null }) {
  const [method, setMethod] = useState<Method>("mada");
  const [step, setStep] = useState<"method" | "verify">("method");
  const [showItem, setShowItem] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const pay = () =>
    start(async () => {
      setError(null);
      const r = await mockPayAction(token); // on success it redirects to the application's status page
      if (r?.error) {
        setError(r.error);
        setStep("method");
      }
    });
  const card = method === "applepay" ? null : TEST_CARDS[method];

  return (
    <div dir="rtl" className="theme-dark flex min-h-dvh items-center justify-center bg-linear-to-r from-night-950 via-night-800 to-slate-400 p-4 text-snow">
      <main className="w-full max-w-[26rem] overflow-hidden rounded-2xl bg-night-900 shadow-2xl ring-1 ring-night-700">
        {/* Merchant and amount */}
        <header className="bg-black p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-night-800 ring-1 ring-night-700">
              <span role="img" aria-label="جمعية تجربة العميل" className="h-6 w-5 bg-[url(/brand/cxa-symbol-white.svg)] bg-contain bg-center bg-no-repeat" />
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-[11px] text-mist">الدفع لـ</p>
              <h1 className="truncate text-[15px] font-medium">جمعية تجربة العميل</h1>
            </div>
            <Link href={`/join/pay/${token}`} aria-label="إلغاء والعودة" className="grid size-9 place-items-center rounded-full bg-night-800 transition hover:bg-night-700">
              <X aria-hidden className="size-4" />
            </Link>
          </div>
          <div className="my-4 h-px bg-night-700" />
          <div className="flex items-center justify-between gap-3">
            <p className="text-2xl font-light">
              <span dir="ltr" className="font-latin tabular-nums">{amount}</span> <span className="text-base text-mist">ر.س</span>
            </p>
            <button
              type="button"
              onClick={() => setShowItem((s) => !s)}
              aria-expanded={showItem}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-night-800 px-3 text-[11px] text-mist ring-1 ring-night-700 transition hover:text-snow"
            >
              عنصر واحد
              <ChevronDown aria-hidden className={cx("size-3.5 transition", showItem && "rotate-180")} />
            </button>
          </div>
          {showItem && (
            <dl className="mt-3 space-y-1.5 rounded-xl bg-night-900 p-3 text-sm ring-1 ring-night-700">
              <div className="flex justify-between gap-3"><dt className="text-mist">العضوية</dt><dd>{item.title}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-mist">المدة</dt><dd>{item.duration}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-mist">باسم</dt><dd className="truncate">{item.holder}</dd></div>
            </dl>
          )}
        </header>

        <div className="space-y-4 p-4">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] text-amber-300">
            <Info aria-hidden className="size-3.5" />
            بيئة دفع تجريبية: لن يُخصم أي مبلغ
          </p>

          {step === "method" ? (
            <>
              <fieldset>
                <legend className="mb-2 text-[11px] text-mist">اختر طريقة الدفع</legend>
                <div className="grid grid-cols-3 gap-2">
                  {METHODS.map((m) => (
                    <label
                      key={m.id}
                      className={cx(
                        "flex h-12 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-500",
                        method === m.id ? "bg-black ring-2 ring-snow" : "bg-night-800 text-mist ring-1 ring-night-700 hover:text-snow",
                      )}
                    >
                      <input type="radio" name="method" value={m.id} checked={method === m.id} onChange={() => setMethod(m.id)} className="sr-only" />
                      {m.icon}
                      <span className={m.latin ? "font-latin text-[13px] font-black" : undefined}>{m.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {card ? (
                <div>
                  <p className="mb-2 text-[11px] text-mist">بيانات البطاقة</p>
                  <div className="overflow-hidden rounded-xl bg-night-800 ring-1 ring-night-700">
                    <CardField label="رقم البطاقة" value={card.number} />
                    <div className="grid grid-cols-2 border-t border-night-700">
                      <CardField label="تاريخ الانتهاء" value="12/30" />
                      <CardField label="رمز الأمان (CVV)" value="123" className="border-s border-night-700" />
                    </div>
                    <CardField label="الاسم على البطاقة" value={item.holder} className="border-t border-night-700" />
                  </div>
                  <p className="mt-2 text-[11px] leading-5 text-mist">بطاقة اختبار معبّأة مسبقاً. لا تُدخل بيانات بطاقة حقيقية في هذه الصفحة.</p>
                </div>
              ) : (
                <p className="rounded-xl bg-night-800 p-3 text-sm leading-6 text-mist ring-1 ring-night-700">
                  ستؤكد الدفع من جهازك عبر Apple Pay. في البيئة التجريبية يكفي الضغط على زر الدفع.
                </p>
              )}

              {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-400">{error}</p>}

              <button
                type="button"
                onClick={() => (card ? setStep("verify") : pay())}
                disabled={pending}
                className="h-12 w-full rounded-full bg-paper font-semibold text-paper-ink transition hover:opacity-90 disabled:opacity-60"
              >
                {pending ? "جاري الدفع…" : card ? `ادفع الآن ${amount} ر.س` : "ادفع عبر Apple Pay"}
              </button>
            </>
          ) : (
            // Card payments then pass the bank's 3-D Secure check, as on the real payment page.
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck aria-hidden className="size-5 text-mint-300" strokeWidth={1.75} />
                <h2 className="font-semibold">التحقق من البنك (3-D Secure)</h2>
              </div>
              <p className="text-sm leading-6 text-mist">
                {phoneTail ? `أرسل البنك رمز تحقق إلى جوالك المنتهي بـ ${phoneTail}` : "أرسل البنك رمز تحقق إلى جوالك"} لتأكيد دفع{" "}
                <span dir="ltr" className="font-latin">{amount}</span> ر.س بالبطاقة المنتهية بـ <span className="font-latin">{card?.last4}</span>. الرمز معبّأ مسبقاً في البيئة التجريبية.
              </p>
              <label className="block">
                <span className="mb-1.5 block text-[11px] text-mist">رمز التحقق</span>
                <input readOnly value="1234" dir="ltr" className="h-12 w-full rounded-xl bg-night-800 text-center font-latin text-xl tracking-[.6em] text-snow outline-none ring-1 ring-night-700" />
              </label>
              <button type="button" onClick={pay} disabled={pending} className="h-12 w-full rounded-full bg-paper font-semibold text-paper-ink transition hover:opacity-90 disabled:opacity-60">
                {pending ? "جاري التحقق والدفع…" : "تأكيد الدفع"}
              </button>
              <button type="button" onClick={() => setStep("method")} disabled={pending} className="w-full text-sm text-mist hover:text-snow">
                رجوع
              </button>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between bg-night-800 px-4 py-3 text-[11px] text-mist">
          <span className="inline-flex items-center gap-1.5">
            <Lock aria-hidden className="size-3.5" />
            اتصال آمن · دفع تجريبي
          </span>
          <span className="font-latin font-black tracking-[.2em] text-violet-300">MADAR</span>
        </footer>
      </main>
    </div>
  );
}
