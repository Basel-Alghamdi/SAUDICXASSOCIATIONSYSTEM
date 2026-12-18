import { Logo } from "@/components/ui";
import Link from "next/link";

export default function JoinLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh ds-glow">
      <header className="border-b border-night-700 bg-night-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href="/join" className="flex items-center gap-2">
            <Logo sub="جمعية تجربة العميل" />
          </Link>
          <Link href="/login" className="text-sm text-slate-600 hover:underline">دخول الفريق</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-6">{children}</main>
    </div>
  );
}
