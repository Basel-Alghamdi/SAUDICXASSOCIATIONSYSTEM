import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { LandingMotion } from "@/components/landing/LandingMotion";

export const metadata: Metadata = {
  title: { absolute: "مدار — عقل واحد يشغّل جمعيتك" },
  description: "مدار: منصة جمعية تجربة العميل. أربع محركات ذكاء اصطناعي تشيل الشغل اليومي عن أعضاء الجمعية.",
};

/** The four engines, as in the Madar landing page design. Each card opens the real feature in the platform. */
const ENGINES = [
  {
    n: "01",
    name: "وكيلك مساعد الريس",
    x: 1060,
    y: 215,
    hex: "#7deaff",
    line: "تكلّمه، وهو ينفّذ.",
    long: "أنشئ فعالية، اسأل كم حضر، وأرسل لهم إيميل. كله بالكلام.",
    img: "/landing/admin.png",
    href: "/app",
  },
  {
    n: "02",
    name: "وكيلك المبرمج",
    x: 380,
    y: 335,
    hex: "#b9a0ff",
    line: "اطلب التعديل، والموقع يتعدّل.",
    long: "تذكرة بكلامك، الذكاء ينفّذها على الموقع، والمسؤول يوصله إيميل.",
    img: "/landing/tickets.png",
    href: "/app/tickets/new",
  },
  {
    n: "03",
    name: "وكيلك المسوّق",
    x: 1000,
    y: 525,
    hex: "#b9a0ff",
    line: "حملات تنكتب وتنقاس.",
    long: "حملات بريدية لكل شريحة من الأعضاء، تجربة قبل الإرسال، وقياس مين تفاعل.",
    img: "/landing/marketing.png",
    href: "/app/campaigns",
  },
  {
    n: "04",
    name: "وكيلك الذيب",
    x: 440,
    y: 625,
    hex: "#8ef0cf",
    line: "يعرف من بيغادر قبل لا يغادر.",
    long: "يتنبأ بمن قد يترك الجمعية، وينبّه المسؤولين مع السبب والخطوة المقترحة.",
    img: "/landing/predict.png",
    href: "/app/monitoring",
  },
] as const;

const MODULES = [
  { t: "العضوية", d: "تقديم، مراجعة، دفع، تفعيل وتجديد.", href: "/join" },
  { t: "البرامج والفعاليات", d: "تسجيل، قبول، تذكير، وحضور بالـ QR.", href: "/events" },
  { t: "الشهادات", d: "شهادة لكل حاضر بضغطة، وتحقق علني.", href: "/app/events" },
  { t: "لوحة البيانات", d: "الأعضاء، الإيرادات، الحضور والطلبات.", href: "/app/dashboard" },
];

// The hole image is semi-transparent up to its square border; fade it out so no hard edge shows while it shrinks.
const EDGE_FADE = "radial-gradient(closest-side, #000 88%, transparent)";

/** Where each engine and its label sit in the 1440×800 orbit scene, and how far it flies from the centre. */
function place(e: (typeof ENGINES)[number]) {
  const right = e.x > 720;
  return {
    node: { "--l": `${e.x - 120}px`, "--t": `${e.y - 120}px` } as CSSProperties,
    lab: { "--ll": `${right ? e.x + 125 : e.x - 375}px`, "--lt": `${e.y - 74}px`, "--la": right ? "left" : "right" } as CSSProperties,
    dx: 720 - e.x,
    dy: 400 - e.y,
  };
}

export default function Landing() {
  return (
    <LandingMotion className="theme-dark theme-landing relative min-h-dvh overflow-x-clip bg-night-950 text-snow">
      {/* The hero's giant hole; on scroll it shrinks into the black hole at the centre of the engines orbit. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[2600px] overflow-hidden">
        {/* A background, not an <img>: Safari can't keep a 3638px image as one moving layer and would draw its white
            "broken image" box mid-scroll; a background that can't be drawn simply isn't. */}
        <div
          data-hole
          className="absolute left-1/2 top-[-169px] -ml-[1819px] size-[3638px] max-w-none bg-[url(/landing/hole.webp)] bg-[length:100%_100%] bg-no-repeat"
          style={{ transformOrigin: "50% 469px", maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE }}
        />
      </div>

      <header className="sticky top-3 z-30 px-3">
        <nav aria-label="الرئيسية" className="m-nav mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-full bg-indigo-500 py-2 ps-5 pe-2 shadow-[0_18px_50px_rgba(4,5,13,.65)]">
          <Link href="/" aria-label="مدار"><Logo className="lp-logo" /></Link>
          <div className="hidden items-center gap-6 text-sm font-semibold sm:flex">
            <a href="#engines" className="hover:text-cyan-300">المحركات</a>
            <a href="#try" className="hover:text-cyan-300">جرّبها</a>
            <a href="#start" className="hover:text-cyan-300">ابدأ</a>
            <Link href="/join" className="hover:text-cyan-300">العضوية</Link>
          </div>
          <Link href="/login" className="m-btn inline-flex min-h-11 items-center gap-2 rounded-full bg-snow px-4 text-sm font-black text-ink">
            جرّب الآن <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-ink text-snow">←</span>
          </Link>
        </nav>
      </header>

      <main className="relative -mt-[3.75rem]">
        <section data-hero className="relative mx-auto flex min-h-[780px] max-w-3xl flex-col items-center px-5 pb-16 pt-[385px] text-center">
          <p className="m-rise font-latin text-xs font-black tracking-[.3em] text-cyan-300">MADAR · ONE MIND, FOUR ENGINES</p>
          <h1 className="m-rise mt-4 text-[2.625rem] font-black leading-[1.2] [text-wrap:balance] sm:text-[4.75rem]" style={{ animationDelay: "80ms" }}>
            مدارك. عقل واحد يشغّل جمعيتك.
          </h1>
          <p className="m-rise mx-auto mt-5 max-w-xl text-lg leading-relaxed text-mist sm:text-[1.375rem]" style={{ animationDelay: "160ms" }}>
            أعضاء الجمعيات كثير، بس أغلبهم غير متفرغين. مدار يشيل عنهم الشغل اليومي بأربع محركات ذكاء اصطناعي.
          </p>
          <div className="m-rise mt-7 flex flex-wrap justify-center gap-3" style={{ animationDelay: "240ms" }}>
            <a href="#engines" className="m-btn inline-flex min-h-12 items-center rounded-full bg-indigo-500 px-6 font-black">شوف المحركات</a>
            <Link href="/join" className="m-btn inline-flex min-h-12 items-center rounded-full border border-night-700 bg-night-900/80 px-6 font-semibold">انضم للجمعية</Link>
          </div>
        </section>

        <section id="engines" data-orbit className="relative scroll-mt-24 pb-10 pt-[60px]">
          <div className="relative px-5 text-center">
            <p className="text-sm font-black text-violet-300">المحركات</p>
            <h2 className="mt-2 text-3xl font-black sm:text-[3.5rem] sm:leading-[1.2]">من المدار تطلع أربع محركات</h2>
            <p className="mt-2 text-mist sm:text-xl">حرّك المؤشر عليها، واضغط أي محرك عشان تجرّبه الآن.</p>
          </div>
          <div data-stage className="lp-stage mt-6 min-[1100px]:mt-0">
            <div data-rings aria-hidden className="lp-rings">
              <div className="absolute -left-[330px] -top-[330px] size-[660px] rounded-full border-2 border-[rgba(125,234,255,.55)] shadow-[0_0_26px_rgba(125,234,255,.45),inset_0_0_26px_rgba(90,60,240,.6)]" />
              <div className="absolute -left-[470px] -top-[470px] size-[940px] rounded-full border-2 border-[rgba(185,160,255,.4)] shadow-[0_0_34px_rgba(90,60,240,.7),inset_0_0_34px_rgba(90,60,240,.5)]" />
              <div className="m-spin absolute -left-[470px] -top-[470px] size-[940px]">
                <span className="absolute -top-[7px] left-1/2 -ml-[7px] size-3.5 rounded-full bg-snow shadow-[0_0_22px_8px_#7deaff]" />
              </div>
              <div className="m-spin absolute -left-[330px] -top-[330px] size-[660px]" style={{ animationDuration: "26s", animationDirection: "reverse" }}>
                <span className="absolute -bottom-1.5 left-1/2 -ml-1.5 size-3 rounded-full bg-violet-300 shadow-[0_0_20px_7px_#5a3cf0]" />
              </div>
            </div>
            <div data-bh aria-hidden className="lp-bh">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img data-bh-still src="/landing/orbit.png" alt="" className="absolute inset-0 size-full transition-opacity duration-400" />
              <canvas data-bh-canvas className="absolute inset-0 size-full" />
            </div>
            {ENGINES.map((e) => {
              const p = place(e);
              return [
                <Link key={`${e.n}-node`} href={e.href} aria-label={`افتح ${e.name}`} data-node data-dx={p.dx} data-dy={p.dy} className="lp-node m-node" style={p.node}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-tilt src={e.img} alt="" className="absolute inset-0 size-full object-contain" />
                </Link>,
                <Link key={`${e.n}-lab`} href={e.href} data-lab className="lp-lab block text-snow" style={p.lab}>
                  <span className="block font-latin text-sm tracking-[.2em]" style={{ color: e.hex }}>{e.n}</span>
                  <span className="block text-2xl font-black leading-tight min-[1100px]:text-[1.875rem]">{e.name}</span>
                  <span className="block text-mist min-[1100px]:text-[1.0625rem]">{e.line}</span>
                  <span className="mt-2.5 inline-block rounded-full border px-4 py-1.5 text-[0.9375rem] font-black" style={{ borderColor: e.hex, color: e.hex }}>افتح المحرك ←</span>
                </Link>,
              ];
            })}
          </div>
        </section>

        <section id="try" className="mx-auto max-w-[1240px] scroll-mt-24 px-4 pb-24 pt-16 sm:px-8">
          <p className="text-sm font-black text-violet-300">جرّبها</p>
          <h2 className="mb-7 mt-2 text-3xl font-black sm:text-5xl">افتح أي محرك وجرّبه الآن.</h2>
          <ul className="grid gap-5 lg:grid-cols-2">
            {ENGINES.map((e) => (
              <li key={e.n}>
                <Link href={e.href} className="m-row flex items-center gap-3.5 rounded-[26px] border border-night-700 bg-night-900 p-[18px] sm:min-h-[190px] sm:gap-[22px] sm:rounded-[36px] sm:px-[30px] sm:py-[26px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-tilt src={e.img} alt="" aria-hidden className="size-[84px] shrink-0 object-contain sm:size-[150px]" />
                  <span className="flex-1">
                    <span className="block text-2xl font-black leading-snug sm:text-[1.875rem]">{e.name}</span>
                    <span className="mt-1 block leading-relaxed text-mist sm:text-lg">{e.long}</span>
                  </span>
                  <span aria-hidden className="hidden size-[52px] shrink-0 items-center justify-center rounded-full font-latin text-[22px] text-ink sm:flex" style={{ background: e.hex }}>←</span>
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
                <Link href={m.href} className="m-row block h-full rounded-3xl border border-night-700 bg-night-900/90 p-5">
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
    </LandingMotion>
  );
}
