import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";
import { loadCertificateTemplate } from "@/features/events/service";
import { getI18n } from "@/lib/i18n/server";
import { TemplateEditor } from "./TemplateEditor";
import { SAMPLE_CERTIFICATE } from "./sampleData";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("قالب الشهادة") };
}
export const dynamic = "force-dynamic";

export default async function CertificateTemplatePage() {
  await requireAdmin("/app/settings/certificate");
  const template = await loadCertificateTemplate();
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t("قالب الشهادة")} subtitle={t("العنوان والتوقيع ونص الشعار. يُطبّق على الشهادات الجديدة؛ الصادرة تبقى كما هي.")} />
      <Card>
        <TemplateEditor initial={template} sample={SAMPLE_CERTIFICATE} />
      </Card>
    </>
  );
}
