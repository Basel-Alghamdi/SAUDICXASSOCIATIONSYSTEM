"use server";

import { redirect } from "next/navigation";
import { JourneyError, completeMockPayment, startCheckout, submitApplication } from "@/features/membership/service";

export type ApplyState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

const friendly = (e: unknown) => {
  if (e instanceof JourneyError) return e.userMessage;
  console.error("[join]", e);
  return "حدث خطأ غير متوقع، حاول مرة أخرى بعد قليل.";
};

export async function applyAction(_prev: ApplyState, formData: FormData): Promise<ApplyState> {
  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  if (values.website) return { error: "تعذّر إرسال الطلب." }; // honeypot
  const raw: Record<string, unknown> = { ...values, agree: values.agree === "on", newsletter: values.newsletter === "on" };
  let token: string;
  try {
    const res = await submitApplication(values.plan_code ?? "", raw);
    if (!res.ok) return { fieldErrors: res.fieldErrors, values, error: "راجع الحقول المظللة." };
    token = res.token;
  } catch (e) {
    return { error: friendly(e), values };
  }
  redirect(`/join/status/${token}?new=1`);
}

export async function payAction(token: string): Promise<{ error?: string }> {
  let url: string | null;
  try {
    url = await startCheckout(token);
  } catch (e) {
    return { error: friendly(e) };
  }
  if (url) redirect(url);
  return { error: "الدفع الإلكتروني غير متاح حالياً." };
}

export async function mockPayAction(token: string): Promise<{ error?: string }> {
  try {
    await completeMockPayment(token);
  } catch (e) {
    return { error: friendly(e) };
  }
  redirect(`/join/status/${token}?paid=1`);
}
