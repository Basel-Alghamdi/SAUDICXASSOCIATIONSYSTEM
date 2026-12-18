// Seeds FAKE demo memberships matching the association's real counts: 187 individuals in force (118 منتسب, 69 سفير),
// plus 6 ناشئة, 3 ذهبية, 1 ماسية and 24 lapsed former members, then 15 demo events
// (12 past with attendance and certificates, 3 upcoming with open registration).
// Usage: npm run db:seed-demo     (replaces any previous demo rows; real data is never touched)
import { seedDemoMembers } from "./lib/demo-members.mjs";
import { seedDemoEvents } from "./lib/demo-events.mjs";
import { seedDemoRenewals } from "./lib/demo-renewals.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  process.exit(1);
}
console.log(await seedDemoMembers({ url, serviceKey }));
console.log(await seedDemoRenewals({ url, serviceKey }));
console.log(await seedDemoEvents({ url, serviceKey }));
