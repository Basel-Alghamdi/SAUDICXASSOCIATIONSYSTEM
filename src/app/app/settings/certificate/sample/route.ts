import { getCurrentStaff } from "@/lib/auth";
import { renderCertificatePdf } from "@/features/certificates/pdf";
import { loadCertificateTemplate, verifyUrl } from "@/features/events/service";
import { SAMPLE_CERTIFICATE } from "../sampleData";

export async function GET() {
  const staff = await getCurrentStaff();
  if (!staff || staff.role !== "admin") return new Response("Forbidden", { status: 403 });
  const pdf = await renderCertificatePdf(await loadCertificateTemplate(), SAMPLE_CERTIFICATE, verifyUrl(SAMPLE_CERTIFICATE.verify_code));
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": 'inline; filename="certificate-sample.pdf"' } });
}
