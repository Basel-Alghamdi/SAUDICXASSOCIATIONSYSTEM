"use server";

import { redirect } from "next/navigation";
import { getCurrentStaff } from "@/lib/auth";
import { checkInByToken, EventError } from "@/features/events/service";

export async function checkInAction(fd: FormData): Promise<void> {
  const token = String(fd.get("token") ?? "");
  const staff = await getCurrentStaff();
  if (!staff) redirect(`/login?next=/checkin/${token}`);
  try {
    await checkInByToken(staff, token);
  } catch (e) {
    if (!(e instanceof EventError)) console.error("[checkin]", e);
  }
  redirect(`/checkin/${token}?done=1`);
}
