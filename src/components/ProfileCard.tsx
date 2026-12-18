"use client";

import { LogOut, Moon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { signOut } from "@/app/login/actions";
import { setTheme, useTheme } from "./ThemeToggle";
import { cx } from "./ui";

type Props = { name: string; role: string; extra?: ReactNode };

const row = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-[15px] text-mist transition hover:bg-slate-100 hover:text-snow";

/** First letter of the name, for the avatar. */
export function initial(name: string) {
  return name.trim().charAt(0) || "؟";
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cx("flex shrink-0 items-center justify-center rounded-full bg-brand-50 font-black text-brand-300", className)}>
      {initial(name)}
    </span>
  );
}

function ThemeRow() {
  const theme = useTheme();
  const dark = theme === "dark";
  const knob = useRef<HTMLSpanElement>(null);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={theme ? dark : undefined}
      onClick={() => setTheme(dark ? "light" : "dark", knob.current)}
      className={row}
    >
      <Moon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
      <span className="flex-1 text-start">الوضع الداكن</span>
      <span aria-hidden className={cx("flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors", dark ? "bg-indigo-500" : "bg-slate-300")}>
        <span ref={knob} className={cx("size-5 rounded-full bg-paper shadow-sm transition-transform", dark && "-translate-x-4")} />
      </span>
    </button>
  );
}

function SignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cx(row, "hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60")}>
      <LogOut aria-hidden className="size-5 shrink-0 -scale-x-100" strokeWidth={1.75} />
      <span className="flex-1 text-start">{pending ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"}</span>
    </button>
  );
}

/** Who is signed in, with the dark-mode switch and sign-out, in one card. */
export function ProfileCard({ name, role, extra, floating }: Props & { floating?: boolean }) {
  return (
    <div
      className={cx(
        "rounded-2xl border border-slate-200 p-1.5",
        floating ? "absolute end-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-night-900 shadow-lg" : "bg-night-950",
      )}
    >
      <div className="flex items-center gap-3 px-2.5 py-2">
        <Avatar name={name} className="size-10 text-lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-snow">{name}</p>
          <p className="truncate text-sm text-mist">{role}</p>
        </div>
      </div>
      {extra && <div className="px-2.5 pb-2">{extra}</div>}
      <div className="mx-2.5 mb-1 h-px bg-slate-200" />
      <ThemeRow />
      <form action={signOut}>
        <SignOutButton />
      </form>
    </div>
  );
}

/** Mobile header: the avatar opens the same profile card. */
export function ProfileMenu({ name, role, extra }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="الحساب والإعدادات"
        className="flex size-11 items-center justify-center rounded-xl transition hover:bg-slate-100"
      >
        <Avatar name={name} className="size-9" />
      </button>
      {open && <ProfileCard name={name} role={role} extra={extra} floating />}
    </div>
  );
}
