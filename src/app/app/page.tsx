import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { MadarChat } from "@/features/voice/MadarChat";
import { suggestionsFor } from "@/features/voice/chat";

export const metadata: Metadata = { title: "مدار" };

/** Home: a clean chat with «مدار». Everything else stays one click away in the menu. */
export default async function HomePage() {
  const staff = await requireStaff("/app");
  return (
    <MadarChat userName={staff.fullName} suggestions={suggestionsFor(staff.role)} />
  );
}
