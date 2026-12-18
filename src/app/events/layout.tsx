import Link from "next/link";
import { Logo } from "@/components/ui";

export default function PublicEventsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="ds-glow min-h-dvh">
      <header className="border-b border-night-700 bg-night-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href="/" aria-label="مدار"><Logo sub="جمعية تجربة العميل" /></Link>
          <nav className="flex items-center gap-4 text-sm text-mist">
            <Link href="/events" className="hover:text-snow">الفعاليات</Link>
            <Link href="/join" className="hover:text-snow">العضوية</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-6">{children}</main>
    </div>
  );
}
