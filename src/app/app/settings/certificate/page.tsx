import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";
import { loadCertificateTemplate } from "@/features/events/service";
import { TemplateEditor } from "./TemplateEditor";
import { SAMPLE_CERTIFICATE } from "./sampleData";

export const metadata: Metadata = { title: "قالب الشهادة" };
export const dynamic = "force-dynamic";

export default async function CertificateTemplatePage() {
  await requireAdmin("/app/settings/certificate");
  const t = await loadCertificateTemplate();
  return (
    <>
      <PageHeader title="قالب الشهادة" subtitle="العنوان والتوقيع ونص الشعار. يُطبّق على الشهادات الجديدة؛ الصادرة تبقى كما هي." />
      <Card>
        <TemplateEditor initial={t} sample={SAMPLE_CERTIFICATE} />
      </Card>
    </>
  );
}
