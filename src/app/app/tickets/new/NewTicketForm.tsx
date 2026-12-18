"use client";

import Link from "next/link";
import { useActionState, useState, useSyncExternalStore } from "react";
import { CircleCheck, ImageIcon, X } from "lucide-react";
import appMap from "@/generated/app-map.json";
import { LAST_PAGE_KEY, isNeutralPage, pageOf } from "@/lib/pageContext";
import { submitTicketAction, type SubmitState } from "../actions";
import { Field, btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";

type PageRef = { route: string; title: string };
// The «تغيير» list: the admin pages in the app map (the same map the server checks the choice against).
const PAGE_CHOICES: PageRef[] = (appMap as { pages: { route: string; title: string | null }[] }).pages.flatMap((p) =>
  p.route.startsWith("/app") && p.title && !isNeutralPage(p.route) ? [{ route: p.route, title: p.title }] : [],
);

export function NewTicketForm({ cancelHref }: { cancelHref: string }) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<SubmitState, FormData>(submitTicketAction, {});
  const [fileNames, setFileNames] = useState<string[]>([]);
  // The page the user came from: added to the request so the plan changes that page (see src/lib/pageContext.ts).
  const lastPath = useSyncExternalStore(
    () => () => {},
    () => sessionStorage.getItem(LAST_PAGE_KEY),
    () => null,
  );
  // undefined: the page the user came from; null: «not about a page»; otherwise the page picked with «تغيير».
  const [chosen, setChosen] = useState<PageRef | null | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const detected = pageOf(lastPath);
  const page = chosen === undefined ? detected : chosen;

  if (state.ok && state.number) {
    return (
      <section className="card flex max-w-[720px] flex-col items-center px-6 py-10 text-center">
        <span aria-hidden className="mb-4 flex size-12 items-center justify-center rounded-xl bg-success-bg text-success-fg">
          <CircleCheck className="size-6" />
        </span>
        <h2 className="text-xl font-semibold">{t("تم استلام طلبك، بانتظار الاعتماد")}</h2>
        <p className="mt-2 text-fg-2">
          {t("رقم الطلب:")} <strong className="ltr mono font-medium text-fg">{state.number}</strong>
        </p>
        <p className="mt-1 text-fg-3">{t("بنرسل لك إيميل أول ما ينتهي التنفيذ.")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href={`/app/tickets/${state.ticketId}`} className={btn.primary}>{t("عرض الطلب")}</Link>
          <Link href="/app/tickets/mine" className={btn.secondary}>{t("طلباتي")}</Link>
        </div>
      </section>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-6">
      <div className="card flex max-w-[720px] flex-col gap-[22px] p-6">
        <Field label={t("اكتب طلبك بكلامك")} help={t("اشرح وش تبغى يتغيّر ووين. ما يحتاج كلام تقني.")}>
          <textarea
            name="description"
            required
            minLength={5}
            maxLength={5000}
            rows={7}
            placeholder={t("مثال: نبغى نضيف فلتر حسب نوع العضوية في صفحة الأعضاء")}
            className="input h-[168px] text-[15px]"
          />
        </Field>

        {detected && (
          <div className="field">
            <span className="field__label">{t("عن صفحة")}</span>
            <div className="flex min-h-10 flex-wrap items-center gap-2">
              {page && <input type="hidden" name="page" value={page.route} />}
              {picking ? (
                <select
                  autoFocus
                  aria-label={t("عن صفحة")}
                  value={page?.route ?? ""}
                  onChange={(e) => {
                    setChosen(PAGE_CHOICES.find((p) => p.route === e.target.value) ?? null);
                    setPicking(false);
                  }}
                  onBlur={() => setPicking(false)}
                  onKeyDown={(e) => e.key === "Escape" && setPicking(false)}
                  className="input w-[320px] max-w-full"
                >
                  <option value="">{t("الطلب مو عن هذي الصفحة")}</option>
                  {PAGE_CHOICES.map((p) => (
                    <option key={p.route} value={p.route}>
                      {t(p.title)}
                    </option>
                  ))}
                </select>
              ) : (
                <>
                  {page ? (
                    <span className="inline-flex h-8 items-center gap-1 rounded-lg bg-selected pe-1 ps-3 text-sm font-medium text-fg-brand">
                      {t(page.title)}
                      <button
                        type="button"
                        onClick={() => setChosen(null)}
                        aria-label={t("الطلب مو عن هذي الصفحة")}
                        title={t("الطلب مو عن هذي الصفحة")}
                        className="flex size-6 items-center justify-center rounded-md hover:bg-surface"
                      >
                        <X aria-hidden className="size-3.5" />
                      </button>
                    </span>
                  ) : (
                    <span className="text-sm text-fg-3">{t("الطلب مو عن هذي الصفحة")}</span>
                  )}
                  <button type="button" onClick={() => setPicking(true)} aria-label={t("تغيير الصفحة")} className={cx(btn.secondary, btn.sm)}>
                    {t("تغيير")}
                  </button>
                </>
              )}
            </div>
            <span className="field__help">{page && chosen === undefined ? t("أخذناها من الصفحة اللي كنت فيها.") : "\u00a0"}</span>
          </div>
        )}

        <div className="field">
          <span className="field__label">
            {t("صورة توضيحية")} <span className="font-normal text-fg-3">{t("(اختياري)")}</span>
          </span>
          {/* The file input covers the whole box, so a screenshot can be dropped on it or picked with a click. */}
          <label className="relative flex h-[88px] cursor-pointer items-center justify-center gap-3 rounded-[10px] border-[1.5px] border-dashed border-line-input bg-subtle px-4 text-sm text-fg-2 focus-within:border-action hover:border-action">
            <ImageIcon aria-hidden className="size-5 shrink-0 text-fg-3" />
            <span className="min-w-0 truncate">
              {fileNames.length ? (
                fileNames.join(t("، "))
              ) : (
                <>
                  {t("اسحب لقطة شاشة هنا، أو")} <span className="font-medium text-fg-brand">{t("اختر ملف")}</span>
                </>
              )}
            </span>
            <input
              type="file"
              name="screenshots"
              accept="image/*"
              multiple
              aria-label={t("صورة توضيحية")}
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={(e) => setFileNames(Array.from(e.target.files ?? []).map((f) => f.name).slice(0, 3))}
            />
          </label>
          <span className="field__help">{t("PNG أو JPG.")}</span>
        </div>
      </div>

      <div className="form-footer max-lg:bottom-20">
        <div className="flex gap-2">
          {/* Same width while sending (a spinner replaces the label); a second press does nothing. */}
          <button
            type="submit"
            aria-busy={pending}
            onClick={(e) => pending && e.preventDefault()}
            className={cx(btn.primary, "min-w-32")}
          >
            {t("إرسال الطلب")}
          </button>
          <Link href={cancelHref} className={btn.secondary}>{t("إلغاء")}</Link>
        </div>
        {state.error ? (
          <p role="alert" className="text-[13px] leading-5 text-danger-fg">{t(state.error)}</p>
        ) : (
          <p className="text-[13px] leading-5 text-fg-3">{t("يوصل للمسؤول للاعتماد.")}</p>
        )}
      </div>
    </form>
  );
}
