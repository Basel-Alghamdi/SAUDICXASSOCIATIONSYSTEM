"use server";

import { redirect } from "next/navigation";
import { createUserClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { logAction } from "@/lib/audit";

export type LoginState = { error?: string };

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!isSupabaseConfigured()) return { error: "المنصة غير مهيّأة بعد (إعدادات قاعدة البيانات ناقصة)." };
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? ""));
  if (!email || !password) return { error: "اكتب البريد الإلكتروني وكلمة المرور." };

  const supabase = await createUserClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: "البريد الإلكتروني أو كلمة المرور غير صحيحة." };
  await logAction({ actorType: "user", actorId: data.user.id, action: "auth.login", entity: "auth", entityId: data.user.id });
  redirect(next);
}

export async function signOut() {
  const supabase = await createUserClient();
  await supabase.auth.signOut();
  redirect("/login");
}
