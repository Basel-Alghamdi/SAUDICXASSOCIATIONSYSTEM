import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";

export const metadata: Metadata = {
  title: { absolute: "مدار — عقل واحد يشغّل جمعيتك" },
  description: "مدار: منصة جمعية تجربة العميل. أربع محركات ذكاء اصطناعي تشيل الشغل اليومي عن أعضاء الجمعية.",
};

/** The four engines, as in the Madar landing page design. Each card opens the real feature in the platform. */
const ENGINES = [
  {
    n: "01",
    name: "وكيل الإدارة",
    line: "تكلّمه، وهو ينفّذ.",
    long: "أنشئ فعالية، اسأل كم حضر، وأرسل لهم إيميل. كله بالكلام.",
    img: "/landing/admin.png",
    color: "text-cyan-300",
    dot: "bg-cyan-300",
    href: "/app",
  },
  {
    n: "02",
    name: "محرك التذاكر",
    line: "اطلب التعديل، والموقع يتعدّل.",
    long: "تذكرة بكلامك، الذكاء ينفّذها على الموقع، والمسؤول يوصله إيميل.",
    img: "/landing/tickets.png",
    color: "text-violet-300",
    dot: "bg-violet-300",
    href: "/app/tickets/new",
  },
  {
    n: "03",
    name: "محرك التسويق",
    line: "حملات تنكتب وتنقاس.",
    long: "حملات بريدية لكل شريحة من الأعضاء، تجربة قبل الإرسال، وقياس مين تفاعل.",
    img: "/landing/marketing.png",
    color: "text-violet-300",
    dot: "bg-violet-300",
    href: "/app/campaigns",
  },
  {
    n: "04",
    name: "محرك التنبؤ",
    line: "يعرف من بيغادر قبل لا يغادر.",
    long: "يتنبأ بمن قد يترك الجمعية، وينبّه المسؤولين مع السبب والخطوة المقترحة.",
    img: "/landing/predict.png",
    color: "text-mint-300",
    dot: "bg-mint-300",
    href: "/app/monitoring",
  },
] as const;

const MODULES = [
  { t: "العضوية", d: "تقديم، مراجعة، دفع، تفعيل وتجديد.", href: "/join" },
  { t: "البرامج والفعاليات", d: "تسجيل، قبول، تذكير، وحضور بالـ QR.", href: "/events" },
  { t: "الشهادات", d: "شهادة لكل حاضر بضغطة، وتحقق علني.", href: "/app/events" },
  { t: "لوحة البيانات", d: "الأعضاء، الإيرادات، الحضور والطلبات.", href: "/app/dashboard" },
];

export default function Landing() {
  return (
    <div className="theme-dark relative min-h-dvh overflow-x-clip bg-night-950 text-snow">
      {/* Hero glow arc */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[44rem] overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/landing/arc.png" alt="" className="absolute left-1/2 top-[-4rem] w-[min(1400px,170vw)] max-w-none -translate-x-1/2" />
        <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-night-950 to-transparent" />
      </div>

      <header className="sticky top-3 z-30 px-3">
        <nav aria-label="الرئيسية" className="mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-full bg-indigo-500 py-2 ps-5 pe-2 shadow-[0_10px_40px_-10px_rgba(90,60,240,.7)]">
          <Link href="/" aria-label="مدار"><Logo /></Link>
          <div className="hidden items-center gap-6 text-sm font-semibold sm:flex">
            <a href="#engines" className="hover:text-cyan-300">المحركات</a>
            <a href="#try" className="hover:text-cyan-300">جرّبها</a>
            <a href="#start" className="hover:text-cyan-300">ابدأ</a>
            <Link href="/join" className="hover:text-cyan-300">العضوية</Link>
          </div>
          <Link href="/login" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-snow px-4 text-sm font-black text-ink transition hover:bg-cyan-300">
            جرّب الآن <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-ink text-snow">←</span>
          </Link>
        </nav>
      </header>

      <main className="relative">
        <section className="mx-auto max-w-3xl px-5 pb-20 pt-40 text-center sm:pt-52">
          <p className="ds-rise font-latin text-xs font-black tracking-[.25em] text-cyan-300">MADAR · ONE MIND, FOUR ENGINES</p>
          <h1 className="ds-rise mt-4 text-[2.5rem] font-black leading-[1.2] sm:text-7xl">
            مدارك. عقل واحد
            <br />
            يشغّل جمعيتك.
          </h1>
          <p className="ds-rise mx-auto mt-5 max-w-xl text-lg leading-relaxed text-mist">
            أعضاء الجمعيات كثير، بس أغلبهم غير متفرغين. مدار يشيل عنهم الشغل اليومي بأربع محركات ذكاء اصطناعي.
          </p>
          <div className="ds-rise mt-7 flex flex-wrap justify-center gap-3">
            <a href="#engines" className="inline-flex min-h-12 items-center rounded-full bg-indigo-500 px-6 font-black transition hover:bg-cyan-300 hover:text-ink">شوف المحركات</a>
            <Link href="/join" className="inline-flex min-h-12 items-center rounded-full border border-night-700 bg-night-950 px-6 font-semibold transition hover:border-cyan-300">انضم للجمعية</Link>
          </div>
        </section>

        <section id="engines" className="mx-auto max-w-5xl scroll-mt-24 px-5 pb-16">
          <div className="text-center">
            <p className="text-sm font-black text-violet-300">المحركات</p>
            <h2 className="mt-2 text-3xl font-black sm:text-5xl">من المدار تطلع أربع محركات</h2>
          </div>
          <div className="relative mx-auto mt-10 grid max-w-4xl items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
            <ul className="space-y-6 md:text-end">
              {ENGINES.filter((_, i) => i % 2 === 0).map((e) => <EngineLabel key={e.n} e={e} />)}
            </ul>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/landing/orbit.png" alt="" aria-hidden className="ds-spin mx-auto hidden w-72 md:block" />
            <ul className="space-y-6">
              {ENGINES.filter((_, i) => i % 2 === 1).map((e) => <EngineLabel key={e.n} e={e} />)}
            </ul>
          </div>
        </section>

        <section id="try" className="mx-auto max-w-5xl scroll-mt-24 px-5 pb-20">
          <p className="text-sm font-black text-violet-300">جرّبها</p>
          <h2 className="mt-2 text-3xl font-black sm:text-4xl">افتح أي محرك وجرّبه الآن.</h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-2">
            {ENGINES.map((e) => (
              <li key={e.n}>
                <Link href={e.href} className="group flex items-center gap-4 rounded-3xl border border-night-700 bg-night-900/90 p-5 transition hover:-translate-x-1 hover:border-cyan-300">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={e.img} alt="" aria-hidden className="size-20 shrink-0 object-contain" />
                  <span className="flex-1">
                    <span className="block text-xl font-black">{e.name}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-mist">{e.long}</span>
                  </span>
                  <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-full text-ink ${e.dot}`}>←</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-5xl px-5 pb-20">
          <p className="text-sm font-black text-violet-300">المنصة</p>
          <h2 className="mt-2 text-3xl font-black sm:text-4xl">كل شغل الجمعية في مكان واحد.</h2>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {MODULES.map((m) => (
              <li key={m.t}>
                <Link href={m.href} className="block h-full rounded-3xl border border-night-700 bg-night-900/90 p-5 transition hover:border-cyan-300">
                  <span className="block text-lg font-black">{m.t}</span>
                  <span className="mt-1 block text-sm text-mist">{m.d}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section id="start" className="mx-auto max-w-5xl scroll-mt-24 px-5 pb-20">
          <div className="flex flex-col items-center gap-8 rounded-[2rem] bg-indigo-500 p-8 sm:flex-row sm:p-12">
            <div className="flex-1">
              <p className="text-sm font-black text-cream-200">ابدأ</p>
              <h2 className="mt-2 text-3xl font-black sm:text-4xl">بنيناه عشان تستخدمونه.</h2>
              <ol className="mt-5 space-y-3 text-lg">
                {["امسح الرمز وافتح المستودع على GitHub.", "انسخه داخل مشروعكم على Replit.", "المهارة الجاهزة تخلّي الوكيل يربط مدار بنظامكم مباشرة."].map((s, i) => (
                  <li key={s} className="flex gap-3"><span className="font-latin font-black text-cream-200">{i + 1}</span><span>{s}</span></li>
                ))}
              </ol>
            </div>
            <a href="https://github.com/Basel-Alghamdi/SAUDICXASSOCIATIONSYSTEM" className="shrink-0 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/landing/qr.png" alt="رمز QR لمستودع مدار على GitHub" className="size-40 rounded-3xl bg-snow p-3" />
              <span className="ltr mt-2 block text-xs underline">github.com/Basel-Alghamdi</span>
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-night-700 px-5 py-6 text-center text-sm text-mist">
        مدار · هاكاثون تجربثون 2026 · جمعية تجربة العميل
      </footer>
    </div>
  );
}

function EngineLabel({ e }: { e: (typeof ENGINES)[number] }) {
  return (
    <li className="flex items-center gap-4 md:flex-row-reverse md:justify-end">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={e.img} alt="" aria-hidden className="size-24 shrink-0 object-contain" />
      <div className="md:text-start">
        <p className={`font-latin text-xs font-black ${e.color}`}>{e.n}</p>
        <p className="text-2xl font-black">{e.name}</p>
        <p className="text-mist">{e.line}</p>
      </div>
    </li>
  );
}
