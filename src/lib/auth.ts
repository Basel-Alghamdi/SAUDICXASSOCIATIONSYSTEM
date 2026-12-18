import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createUserClient } from "@/lib/supabase/server";
import { adminDb } from "@/lib/supabase/admin";

export type Role = "admin" | "tech_reviewer" | "finance" | "staff_volunteer" | "board";

export type Staff = {
  userId: string;
  email: string;
  fullName: string;
  role: Role;
};

export const ROLE_LABELS: Record<Role, string> = {
  admin: "مسؤول",
  tech_reviewer: "مراجع فني",
  finance: "المالية",
  staff_volunteer: "متطوع",
  board: "مجلس الإدارة",
};

/** The logged-in, active staff member, or null. Cached per request. */
export const getCurrentStaff = cache(async (): Promise<Staff | null> => {
  const supabase = await createUserClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: profile } = await adminDb()
    .from("staff_profiles")
    .select("full_name, email, role, active")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!profile || !profile.active) return null;
  return {
    userId: auth.user.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role as Role,
  };
});

export const isAdmin = (s: Staff | null) => s?.role === "admin";
/** Admins and tech reviewers can see every ticket and the technical details. */
export const canSeeAllTickets = (s: Staff | null) => s?.role === "admin" || s?.role === "tech_reviewer";

/** Personal member data: admins, finance and the board. */
export const canSeeMembers = (s: Staff | null) => s?.role === "admin" || s?.role === "finance" || s?.role === "board";

export async function requireMembersAccess(nextPath = "/app/members"): Promise<Staff> {
  const staff = await requireStaff(nextPath);
  if (!canSeeMembers(staff)) redirect("/app");
  return staff;
}

export async function requireStaff(nextPath = "/app"): Promise<Staff> {
  const staff = await getCurrentStaff();
  if (!staff) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return staff;
}

export async function requireAdmin(nextPath = "/app"): Promise<Staff> {
  const staff = await requireStaff(nextPath);
  if (staff.role !== "admin") redirect("/app");
  return staff;
}

/** Only allow same-site relative redirects after login. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/app";
  return next;
}
