"use client";

import { ChevronsUpDown, Languages, LogOut, Moon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { signOut } from "@/app/login/actions";
import { setTheme, useTheme } from "./ThemeToggle";
import { cx } from "./ui";
import { useI18n, useSwitchLocale } from "@/lib/i18n/client";

const row = "flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-sm text-mist transition hover:bg-slate-100 hover:text-snow";

/** First letter of the name, for the avatar. */
export function initial(name: string) {
  return name.trim().charAt(0) || "؟";
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cx("flex shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-black text-brand-300", className)}>
      {initial(name)}
    </span>
  );
}

function ThemeRow() {
  const theme = useTheme();
  const dark = theme === "dark";
  const knob = useRef<HTMLSpanElement>(null);
  const { t } = useI18n();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={theme ? dark : undefined}
      onClick={() => setTheme(dark ? "light" : "dark", knob.current)}
      className={row}
    >
      <Moon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
      <span className="flex-1 text-start">{t("الوضع الداكن")}</span>
      <span aria-hidden className={cx("flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors", dark ? "bg-indigo-500" : "bg-slate-300")}>
        <span ref={knob} className={cx("size-4 rounded-full bg-paper shadow-sm transition-[margin]", dark && "ms-4")} />
      </span>
    </button>
  );
}

/** Switches between Arabic and English; the label is the language you switch to. */
function LanguageRow() {
  const { locale } = useI18n();
  const switchLocale = useSwitchLocale();
  const next = locale === "ar" ? "en" : "ar";
  return (
    <button type="button" onClick={() => switchLocale(next)} className={row}>
      <Languages aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
      <span lang={next} className="flex-1 text-start">{next === "en" ? "English" : "العربية"}</span>
    </button>
  );
}

function SignOutButton() {
  const { pending } = useFormStatus();
  const { t } = useI18n();
  return (
    <button type="submit" disabled={pending} className={cx(row, "hover:bg-rose-50 hover:text-rose-700 disabled:opacity-60")}>
      <LogOut aria-hidden className="size-4 shrink-0 [&:dir(rtl)]:-scale-x-100" strokeWidth={1.75} />
      <span className="flex-1 text-start">{pending ? t("جارٍ تسجيل الخروج…") : t("تسجيل الخروج")}</span>
    </button>
  );
}

type Props = {
  name: string;
  role: string;
  /** Shown at the top of the popup (e.g. the demo-mode badge). */
  extra?: ReactNode;
  /** Side menu: name + role button, popup opens upward. Header: avatar only, popup opens downward. */
  variant: "sidebar" | "header";
};

/** Who is signed in. Clicking opens a small popup with the dark-mode switch, the language and sign-out. */
export function ProfileMenu({ name, role, extra, variant }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popupId = useId();
  const sidebar = variant === "sidebar";
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      trigger.current?.focus();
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
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={popupId}
        aria-label={sidebar ? undefined : t("الحساب والإعدادات")}
        className={cx(
          "flex items-center rounded-xl transition hover:bg-slate-100",
          sidebar ? "w-full gap-2.5 px-2 py-1.5 text-start" : "size-11 justify-center",
          open && "bg-slate-100",
        )}
      >
        <Avatar name={name} className="size-8" />
        {sidebar && (
          <>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-medium text-snow">{name}</span>
              <span className="block truncate text-xs text-mist">{role}</span>
            </span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-mist" strokeWidth={1.75} />
          </>
        )}
      </button>

      {open && (
        <div
          id={popupId}
          className={cx(
            "absolute z-40 rounded-xl border border-slate-200 bg-night-900 p-1 shadow-lg transition duration-150 ease-out starting:scale-95 starting:opacity-0",
            sidebar ? "inset-x-0 bottom-full mb-2 origin-bottom" : "end-0 top-full mt-2 w-60 [&:dir(ltr)]:origin-top-right [&:dir(rtl)]:origin-top-left",
          )}
        >
          {!sidebar && (
            <div className="px-2.5 pb-1.5 pt-2 leading-tight">
              <p className="truncate text-sm font-medium text-snow">{name}</p>
              <p className="truncate text-xs text-mist">{role}</p>
            </div>
          )}
          {extra && <div className="px-2.5 py-1.5">{extra}</div>}
          {(!sidebar || extra) && <div className="mx-1 my-1 h-px bg-slate-200" />}
          <ThemeRow />
          <LanguageRow />
          <form action={signOut}>
            <SignOutButton />
          </form>
        </div>
      )}
    </div>
  );
}
