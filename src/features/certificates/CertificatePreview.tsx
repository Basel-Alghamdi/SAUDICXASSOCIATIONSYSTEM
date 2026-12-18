import { certificateLines, type CertificateData, type CertificateTemplate } from "./template";

/** HTML twin of the PDF certificate (landscape A4), used for the live preview while editing the template. Flat paper (design v2: no shadow). */
export function CertificatePreview({ t, d }: { t: CertificateTemplate; d: CertificateData }) {
  const l = certificateLines(t, d);
  return (
    <div dir="rtl" className="relative aspect-[842/595] w-full overflow-hidden rounded-md bg-paper text-paper-ink ring-1 ring-line" style={{ containerType: "inline-size" }}>
      <div className="absolute inset-x-0 top-0 h-[2.4%] bg-indigo-500" />
      <div className="absolute inset-x-0 bottom-0 h-[1%] bg-cyan-500" />
      <div className="absolute inset-[4%] top-[5%] border border-violet-300" />
      <div className="absolute start-[5.2%] top-[8%] flex items-center gap-[2.2cqw]">
        <span role="img" aria-label="جمعية تجربة العميل" className="aspect-[632/376] w-[9.2cqw] shrink-0 bg-[url(/brand/cx-logo-hd.png)] bg-contain bg-no-repeat" />
        <div className="text-start">
          <p className="font-black leading-none" style={{ fontSize: "3.6cqw" }}>{t.logo_text}</p>
          <p className="text-paper-ink/75" style={{ fontSize: "1.45cqw" }}>{t.association}</p>
        </div>
      </div>
      <p className="font-latin absolute end-[7%] top-[11%] font-black text-indigo-500" style={{ fontSize: "1.2cqw" }}>MADAR</p>
      <div className="absolute inset-x-[10%] top-[22%] text-center">
        <p className="font-black text-indigo-800" style={{ fontSize: "5.5cqw" }}>{l.title}</p>
        <p className="mt-[1.5cqw] text-paper-ink/75" style={{ fontSize: "2cqw" }}>{l.intro}</p>
        <p className="mt-[2cqw] font-black" style={{ fontSize: "4.5cqw" }}>{l.name}</p>
        <div className="mx-auto mt-[.6cqw] h-[.25cqw] w-[28%] bg-cyan-500" />
        <p className="mt-[2.6cqw] font-black" style={{ fontSize: "2.25cqw" }}>{l.attended}</p>
        <p className="mt-[1cqw] text-paper-ink/75" style={{ fontSize: "1.8cqw" }}>{l.details}</p>
      </div>
      <div className="absolute bottom-[13%] start-[10%] w-[24%] text-center">
        <div className="mb-[1.2cqw] h-px bg-paper-ink/60" />
        <p className="font-black" style={{ fontSize: "1.8cqw" }}>{t.signatory_name}</p>
        <p className="text-paper-ink/75" style={{ fontSize: "1.3cqw" }}>{t.signatory_title}</p>
      </div>
      <div className="absolute bottom-[10%] end-[7%] flex items-center gap-[1.5cqw]">
        <div className="text-end" style={{ fontSize: "1.3cqw" }}>
          <p className="font-black">امسح للتحقق من الشهادة</p>
          <p className="font-latin font-black text-indigo-500">{l.serial}</p>
        </div>
        <div className="grid size-[9.7cqw] grid-cols-5 gap-[.3cqw] bg-paper p-[.6cqw]">
          {Array.from({ length: 25 }, (_, i) => <span key={i} className={(i * 7) % 3 ? "bg-paper-ink" : ""} />)}
        </div>
      </div>
    </div>
  );
}
