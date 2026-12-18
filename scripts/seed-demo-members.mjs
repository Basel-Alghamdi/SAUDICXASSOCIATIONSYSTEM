// Seeds ~197 FAKE demo memberships (118 منتسب, 69 سفير, 6 ناشئة, 3 ذهبية, 1 ماسية).
// Usage: npm run db:seed-demo     (replaces any previous demo rows; real data is never touched)
import { seedDemoMembers } from "./lib/demo-members.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}
console.log(await seedDemoMembers({ url, serviceKey }));
