"use server";

import { redirect } from "next/navigation";
import { RegistrationSchema } from "@/features/events/model";
import { EventError, registerForEvent } from "@/features/events/service";

export type RegisterState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

export async function registerAction(_prev: RegisterState, fd: FormData): Promise<RegisterState> {
  const values: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") values[k] = v;
  if (values.website) return { error: "تعذّر التسجيل." }; // honeypot
  const parsed = RegistrationSchema.safeParse({ ...values, is_member: values.is_member === "yes" });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { fieldErrors, values };
  }
  let token: string;
  try {
    token = (await registerForEvent(values.slug ?? "", parsed.data)).publicToken;
  } catch (e) {
    if (e instanceof EventError) return { error: e.userMessage, values };
    console.error("[events:register]", e);
    return { error: "حدث خطأ غير متوقع، حاول مرة أخرى.", values };
  }
  redirect(`/events/r/${token}`);
}
