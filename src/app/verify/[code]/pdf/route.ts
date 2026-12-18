import { renderCertificatePdf } from "@/features/certificates/pdf";
import { normalizeTemplate } from "@/features/certificates/template";
import { EVENT_KINDS } from "@/features/events/model";
import { getCertificateByCode, verifyUrl } from "@/features/events/service";

/** The certificate PDF, regenerated from the stored snapshot (template texts as they were at issue time). */
export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const cert = await getCertificateByCode((await ctx.params).code.toUpperCase());
  if (!cert) return new Response("Not found", { status: 404 });
  const pdf = await renderCertificatePdf(
    normalizeTemplate(cert.template),
    { serial: cert.serial, verify_code: cert.verify_code, recipient_name: cert.recipient_name, program_title: cert.program_title, cpd_hours: Number(cert.cpd_hours), event_date: cert.event_date, kind_label: EVENT_KINDS[cert.kind] },
    verifyUrl(cert.verify_code),
  );
  return new Response(new Uint8Array(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="certificate-${cert.serial}.pdf"`, "cache-control": "private, max-age=3600" },
  });
}
