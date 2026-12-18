"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ChangeEvent } from "react";
import { BadgeCheck, Check, CircleAlert, CircleCheck, Copy, Download, ExternalLink, ImagePlus, Share2, Trash2 } from "lucide-react";
import { btn, cx } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
import {
  CARD_DESIGNS,
  CARD_DESIGN_NAMES,
  HONORIFICS,
  LOGO_RATIO,
  LOGO_SRC,
  SIZE,
  caption,
  cardLayout,
  initials,
  shareLinks,
  type CardDesign,
  type CardInput,
  type CardLayout,
  type CardMessage,
  type Honorific,
  type Paint,
} from "./card";

type Assets = { logos: { white?: HTMLImageElement; indigo?: HTMLImageElement }; family: { ar: string; latin: string } };

const fill = (ctx: CanvasRenderingContext2D, p: Paint) => {
  if (typeof p === "string") return p;
  const { x, y, r, stops } = p.radial;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
};

/** Draws a card layout on a SIZE×SIZE canvas context (already scaled for thumbnails). */
function drawCard(ctx: CanvasRenderingContext2D, layout: CardLayout, a: Assets, photo: ImageBitmap | null, name: string, organization: boolean) {
  const font = (size: number, bold?: boolean, latin?: boolean) => `${bold ? 900 : 400} ${size}px ${latin ? a.family.latin : a.family.ar}`;
  ctx.fillStyle = fill(ctx, layout.bg);
  ctx.fillRect(0, 0, SIZE, SIZE);
  for (const el of layout.els) {
    ctx.save();
    if (el.k === "rect") {
      ctx.fillStyle = el.fill;
      ctx.fillRect(el.x, el.y, el.w, el.h);
    } else if (el.k === "circle") {
      ctx.globalAlpha = el.o ?? 1;
      ctx.beginPath();
      ctx.arc(el.x, el.y, el.r, 0, Math.PI * 2);
      if (el.fill) {
        ctx.fillStyle = el.fill;
        ctx.fill();
      }
      if (el.stroke) {
        ctx.strokeStyle = el.stroke;
        ctx.lineWidth = el.sw ?? 1;
        ctx.stroke();
      }
    } else if (el.k === "line") {
      ctx.globalAlpha = el.o ?? 1;
      ctx.strokeStyle = el.stroke;
      ctx.lineWidth = el.sw;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(el.x1, el.y1);
      ctx.lineTo(el.x2, el.y2);
      ctx.stroke();
    } else if (el.k === "logo") {
      const img = a.logos[el.variant];
      if (img) ctx.drawImage(img, el.x, el.y, el.w, el.w * LOGO_RATIO);
    } else if (el.k === "photo") {
      ctx.beginPath();
      ctx.arc(el.x, el.y, el.r, 0, Math.PI * 2);
      ctx.fillStyle = el.fill;
      ctx.fill();
      if (photo) {
        ctx.clip();
        // Cover the circle; crop more from the bottom than the top so faces stay in frame.
        const s = Math.max((2 * el.r) / photo.width, (2 * el.r) / photo.height);
        const w = photo.width * s;
        const h = photo.height * s;
        ctx.drawImage(photo, el.x - w / 2, el.y - el.r - (h - 2 * el.r) * 0.3, w, h);
      } else {
        const size = el.r * 0.6;
        ctx.font = font(size, true);
        ctx.direction = "rtl";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = el.ink;
        ctx.fillText(initials(name, organization), el.x, el.y + size * 0.05);
      }
    } else {
      // A line of one or more runs (e.g. regular + bold). Arabic runs read right to left, Latin ones left to right.
      ctx.direction = el.latin ? "ltr" : "rtl";
      ctx.textBaseline = "alphabetic";
      const gap = (s: number) => s * 0.28;
      const width = (s: number) =>
        el.runs.reduce((sum, r, i) => {
          ctx.font = font(s, r.bold, el.latin);
          return sum + ctx.measureText(r.text).width + (i ? gap(s) : 0);
        }, 0);
      let size = el.size;
      let total = width(size);
      if (el.maxWidth && total > el.maxWidth) {
        size = (size * el.maxWidth) / total;
        total = width(size);
      }
      if (el.latin) {
        ctx.font = font(size, false, true);
        ctx.textAlign = el.align;
        ctx.fillStyle = el.runs[0]?.color ?? el.color;
        ctx.fillText(el.runs.map((r) => r.text).join(" "), el.x, el.y);
      } else {
        let right = el.align === "center" ? el.x + total / 2 : el.align === "right" ? el.x : el.x + total;
        ctx.textAlign = "right";
        for (const r of el.runs) {
          ctx.font = font(size, r.bold);
          ctx.fillStyle = r.color ?? el.color;
          ctx.fillText(r.text, right, el.y);
          right -= ctx.measureText(r.text).width + gap(size);
        }
      }
    }
    ctx.restore();
  }
}

/** Loads the logos and the card fonts (the app's Favorit Arabic and Coco Gothic, from next/font's CSS variables). */
async function loadAssets(): Promise<Assets> {
  const css = getComputedStyle(document.documentElement);
  const family = { ar: css.getPropertyValue("--font-favorit").trim() || "sans-serif", latin: css.getPropertyValue("--font-coco").trim() || "sans-serif" };
  const logo = async (src: string) => {
    const img = new Image();
    img.src = src;
    await img.decode().catch(() => undefined);
    return img.complete && img.naturalWidth ? img : undefined;
  };
  const [white, indigo] = await Promise.all([
    logo(LOGO_SRC.white),
    logo(LOGO_SRC.indigo),
    document.fonts.load(`400 40px ${family.ar}`, "ع"),
    document.fonts.load(`900 40px ${family.ar}`, "ع"),
    document.fonts.load(`900 40px ${family.latin}`, "a"),
  ]);
  return { logos: { white, indigo }, family };
}

const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));

/** Whether this browser can share image files (phones: straight to LinkedIn, X, WhatsApp, Instagram…). */
const canShareFiles = () => {
  if (typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [new File([new Blob()], "card.png", { type: "image/png" })] });
};
const noSubscribe = () => () => {};

type Props = {
  name: string;
  /** Plan name in Arabic, e.g. «سفير». */
  plan: string;
  organization: boolean;
  /** «welcome» for the association's own posts, «proud» for the member's. */
  defaultMessage: CardMessage;
  /**
   * Staff page «قالب المنتسب»: the member's stored photo (same-origin URL), or null when they have none. When set
   * (even to null) the photo is managed by the page, so the studio hides its own on-device photo picker.
   */
  photoUrl?: string | null;
  /** Staff page: records the card as issued; on success the PNG is downloaded too. */
  onIssue?: (choice: { design: CardDesign; message: CardMessage; honorific: Honorific }) => Promise<{ ok: true } | { ok: false; error: string }>;
};

/**
 * Make a 1080×1080 card announcing the membership, in one of the association's designs, then download it or share it
 * to LinkedIn, X or WhatsApp. The name and plan come from the membership; the photo stays in the browser.
 */
export function ShareCardStudio({ name, plan, organization, defaultMessage, photoUrl, onIssue }: Props) {
  const { t } = useI18n();
  const ids = { msg: useId(), honor: useId(), text: useId(), photo: useId() };
  const main = useRef<HTMLCanvasElement>(null);
  const thumbs = useRef<(HTMLCanvasElement | null)[]>([]);
  const [assets, setAssets] = useState<Assets | null>(null);
  const [design, setDesign] = useState<CardDesign>("official");
  const [message, setMessage] = useState<CardMessage>(defaultMessage);
  const [honorific, setHonorific] = useState<Honorific>("");
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  // The post text follows the message and honorific; an edit is kept until one of those changes.
  const [edit, setEdit] = useState<{ key: string; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [issued, setIssued] = useState<{ ok: boolean; text: string } | null>(null);
  const managedPhoto = photoUrl !== undefined;
  const shareFiles = useSyncExternalStore(noSubscribe, canShareFiles, () => false);

  const input = (d: CardDesign): CardInput => ({ design: d, message, name, plan, honorific, organization });
  const textKey = `${message}|${honorific}`;
  const text = edit?.key === textKey ? edit.text : caption(input(design));

  useEffect(() => {
    let live = true;
    loadAssets().then((a) => live && setAssets(a));
    return () => {
      live = false;
    };
  }, []);

  // The page remounts the studio (key) when the member or their photo changes.
  useEffect(() => {
    if (!photoUrl) return;
    let live = true;
    fetch(photoUrl, { cache: "no-store" })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => createImageBitmap(b, { imageOrientation: "from-image" }))
      .then((bmp) => live && setPhoto(bmp))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [photoUrl]);

  useEffect(() => {
    if (!assets) return;
    const ctx = main.current?.getContext("2d");
    if (ctx) drawCard(ctx, cardLayout(input(design)), assets, photo, name, organization);
    CARD_DESIGNS.forEach((d, i) => {
      const c = thumbs.current[i]?.getContext("2d");
      if (!c) return;
      c.setTransform(c.canvas.width / SIZE, 0, 0, c.canvas.width / SIZE, 0, 0);
      drawCard(c, cardLayout(input(d)), assets, photo, name, organization);
    });
    // input() reads message/honorific/name/plan/organization
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, design, message, honorific, photo, name, plan, organization]);

  const pickPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
    if (bmp) setPhoto(bmp);
  };

  const fileName = `cxa-${message === "welcome" ? "welcome" : "member"}-${design}.png`;
  const download = async () => {
    if (!main.current) return;
    const blob = await toBlob(main.current);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const issue = async () => {
    if (!onIssue || issuing) return;
    setIssuing(true);
    setIssued(null);
    const r = await onIssue({ design, message, honorific }).catch(() => ({ ok: false as const, error: "تعذّر الإصدار، حاول مرة أخرى." }));
    setIssuing(false);
    if (r.ok) {
      await download();
      setIssued({ ok: true, text: t("تم إصدار البطاقة وحفظها في السجل.") });
    } else setIssued({ ok: false, text: t(r.error) });
  };
  const share = async () => {
    if (!main.current) return;
    const blob = await toBlob(main.current);
    if (!blob) return;
    await navigator.share({ files: [new File([blob], fileName, { type: "image/png" })], text }).catch(() => undefined);
  };
  const copy = async () => {
    await navigator.clipboard.writeText(text).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const links = shareLinks(text);

  return (
    <div className="@container">
    <div className="grid gap-5 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <canvas
          ref={main}
          width={SIZE}
          height={SIZE}
          role="img"
          aria-label={t("معاينة البطاقة")}
          className={cx("aspect-square w-full rounded-xl ring-1 ring-line", !assets && "animate-pulse bg-subtle")}
        />
        <fieldset>
          <legend className="field__label mb-2">{t("التصميم")}</legend>
          <div className="grid grid-cols-4 gap-2">
            {CARD_DESIGNS.map((d, i) => (
              <label
                key={d}
                className={cx(
                  "cursor-pointer rounded-lg border p-1 text-center text-[12px] transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500",
                  design === d ? "border-brand-500 font-semibold text-fg-brand" : "border-line text-fg-2 hover:border-line-strong",
                )}
              >
                <input type="radio" name={`${ids.msg}-design`} value={d} checked={design === d} onChange={() => setDesign(d)} className="sr-only" />
                <canvas ref={(el) => { thumbs.current[i] = el; }} width={216} height={216} aria-hidden className="block aspect-square w-full rounded-md" />
                <span className="mt-1 block">{t(CARD_DESIGN_NAMES[d])}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="flex flex-col gap-4">
        <fieldset>
          <legend className="field__label mb-2">{t("الرسالة")}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["proud", "welcome"] as const).map((m) => (
              <label
                key={m}
                className={cx(
                  "cursor-pointer rounded-lg border px-3 py-2.5 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500",
                  message === m ? "border-brand-500 bg-brand-subtle font-semibold text-fg-brand" : "border-line text-fg-2 hover:border-line-strong",
                )}
              >
                <input type="radio" name={ids.msg} value={m} checked={message === m} onChange={() => setMessage(m)} className="sr-only" />
                {m === "proud" ? t("إعلان شخصي") : t("ترحيب الجمعية")}
                <span className="mt-0.5 block text-[12px] font-normal text-fg-3">
                  {m === "proud" ? (organization ? t("«يسعدنا انضمامنا للجمعية…»") : t("«يسعدني انضمامي للجمعية…»")) : t("«نرحب بعضو الجمعية…»")}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {!organization && (
          <div>
            <label htmlFor={ids.honor} className="field__label mb-2 block">{t("اللقب")}</label>
            <select id={ids.honor} value={honorific} onChange={(e) => setHonorific(e.target.value as Honorific)} className="input w-full">
              {HONORIFICS.map((h) => (
                <option key={h || "none"} value={h}>{h ? t(h) : t("بدون لقب")}</option>
              ))}
            </select>
          </div>
        )}

        {!managedPhoto && (
        <div>
          <span className="field__label mb-2 block">{t("الصورة")}</span>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={ids.photo} className={cx(btn.secondary, "cursor-pointer")}>
              <ImagePlus aria-hidden className="size-4" strokeWidth={1.75} />
              {photo ? t("غيّر الصورة") : t("أضف صورة")}
            </label>
            <input id={ids.photo} type="file" accept="image/*" onChange={pickPhoto} className="sr-only" />
            {photo && (
              <button type="button" onClick={() => setPhoto(null)} className={btn.ghost}>
                <Trash2 aria-hidden className="size-4" strokeWidth={1.75} />
                {t("إزالة الصورة")}
              </button>
            )}
          </div>
          <p className="field__help mt-1.5">{t("الصورة تبقى على جهازك ولا تُرفع لأي مكان. بدونها تظهر الأحرف الأولى من الاسم.")}</p>
        </div>
        )}

        <div>
          <label htmlFor={ids.text} className="field__label mb-2 block">{t("نص المنشور")}</label>
          <textarea id={ids.text} value={text} onChange={(e) => setEdit({ key: textKey, text: e.target.value })} rows={7} dir="rtl" className="input min-h-40 w-full py-2 leading-6 [unicode-bidi:plaintext]" />
        </div>

        <div className="flex flex-wrap gap-2">
          {onIssue && (
            <button type="button" onClick={issue} disabled={!assets || issuing} aria-busy={issuing || undefined} className={btn.primary}>
              <BadgeCheck aria-hidden className="size-4" strokeWidth={1.75} />
              {t("إصدار البطاقة")}
            </button>
          )}
          <button type="button" onClick={download} disabled={!assets} className={onIssue ? btn.secondary : btn.primary}>
            <Download aria-hidden className="size-4" strokeWidth={1.75} />
            {t("تنزيل الصورة")}
          </button>
          {shareFiles && (
            <button type="button" onClick={share} disabled={!assets} className={btn.secondary}>
              <Share2 aria-hidden className="size-4" strokeWidth={1.75} />
              {t("مشاركة")}
            </button>
          )}
          <button type="button" onClick={copy} className={btn.secondary}>
            {copied ? <Check aria-hidden className="size-4" strokeWidth={1.75} /> : <Copy aria-hidden className="size-4" strokeWidth={1.75} />}
            {copied ? t("تم النسخ") : t("نسخ النص")}
          </button>
        </div>
        {issued && (
          <p role="status" className={cx("flex items-center gap-2 text-sm", issued.ok ? "text-success-fg" : "text-danger-fg")}>
            {issued.ok ? <CircleCheck aria-hidden className="size-4 shrink-0" strokeWidth={1.75} /> : <CircleAlert aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />}
            {issued.text}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["LinkedIn", links.linkedin],
              ["X", links.x],
              ["WhatsApp", links.whatsapp],
            ] as const
          ).map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer" className={cx(btn.ghost, "font-latin")}>
              {label}
              <ExternalLink aria-hidden className="size-3.5" strokeWidth={1.75} />
            </a>
          ))}
        </div>
        <p className="field__help">{t("على الجوال يرسل زر «مشاركة» الصورة والنص معاً. على الكمبيوتر: نزّل الصورة، ثم افتح الشبكة وأرفقها مع النص.")}</p>
      </div>
    </div>
    </div>
  );
}
