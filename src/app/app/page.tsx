import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { MadarChat } from "@/features/voice/MadarChat";
import { suggestionsFor } from "@/features/voice/chat";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t("مدار") };
}

/** Home: a clean chat with «مدار». Everything else stays one click away in the menu. */
export default async function HomePage() {
  const staff = await requireStaff("/app");
  return (
    <MadarChat userName={staff.fullName} suggestions={suggestionsFor(staff.role)} />
  );
}
