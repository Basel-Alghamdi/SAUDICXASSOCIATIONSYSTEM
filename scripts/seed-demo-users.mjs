// Creates the two demo logins (admin + staff_volunteer) through the Supabase Admin API.
// Usage: npm run db:seed
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });

const users = [
  { email: "admin@madar.demo", password: process.env.DEMO_ADMIN_PASSWORD ?? "Madar-Admin-2026", full_name: "مسؤول الجمعية", role: "admin" },
  { email: "staff@madar.demo", password: process.env.DEMO_STAFF_PASSWORD ?? "Madar-Staff-2026", full_name: "متطوع الجمعية", role: "staff_volunteer" },
];

for (const u of users) {
  let userId;
  const { data, error } = await supabase.auth.admin.createUser({ email: u.email, password: u.password, email_confirm: true });
  if (error) {
    const { data: list, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 });
    if (listError) throw listError;
    userId = list.users.find((x) => x.email === u.email)?.id;
    if (!userId) throw error;
    await supabase.auth.admin.updateUserById(userId, { password: u.password });
  } else {
    userId = data.user.id;
  }
  const { error: profileError } = await supabase.from("staff_profiles").upsert({
    user_id: userId, full_name: u.full_name, email: u.email, role: u.role, active: true,
  });
  if (profileError) throw profileError;
  console.log(`${u.role.padEnd(16)} ${u.email}  /  ${u.password}`);
}
