import Link from "next/link";

export default function JoinLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-brand-50 to-slate-50">
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href="/join" className="flex items-center gap-2">
            <span className="flex size-10 items-center justify-center rounded-xl bg-brand-700 text-xl font-bold text-white">م</span>
            <span>
              <span className="block font-bold">جمعية تجربة العميل</span>
              <span className="block text-xs text-slate-500">العضوية</span>
            </span>
          </Link>
          <Link href="/login" className="text-sm text-slate-600 hover:underline">دخول الفريق</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-6">{children}</main>
    </div>
  );
}
