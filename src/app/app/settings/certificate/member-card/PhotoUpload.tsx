"use client";

import { useId, useState, useTransition, type ChangeEvent } from "react";
import { ImagePlus } from "lucide-react";
import { btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import { photoError } from "@/features/social/memberCard";
import type { MemberCardResult } from "./actions";

/** Upload or replace the member's card photo. The page refreshes (revalidatePath) and the card shows it. */
export function PhotoUpload({ hasPhoto, upload }: { hasPhoto: boolean; upload: (fd: FormData) => Promise<MemberCardResult> }) {
  const { t } = useI18n();
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const bad = photoError(file);
    if (bad || !file) return setError(bad);
    setError(null);
    const fd = new FormData();
    fd.set("photo", file);
    start(async () => {
      const r = await upload(fd).catch(() => ({ ok: false as const, error: "تعذّر رفع الصورة، حاول مرة أخرى." }));
      if (!r.ok) setError(r.error);
    });
  };

  return (
    <div>
      <label htmlFor={id} aria-busy={pending || undefined} className={cx(btn.secondary, "cursor-pointer", pending && "pointer-events-none opacity-60")}>
        <ImagePlus aria-hidden className="size-4" strokeWidth={1.75} />
        {pending ? t("جارٍ رفع الصورة…") : hasPhoto ? t("غيّر صورة العضو") : t("ارفع صورة العضو")}
      </label>
      <input id={id} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={pending} className="sr-only" />
      <p role={error ? "alert" : undefined} className={cx("field__help mt-1.5", error && "field__help--error")}>
        {error ? t(error) : t("JPG أو PNG أو WebP، حتى 5 ميجابايت. تُحفظ للعضو وتظهر على بطاقته.")}
      </p>
    </div>
  );
}
