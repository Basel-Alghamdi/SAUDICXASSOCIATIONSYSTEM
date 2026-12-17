import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ sha: env.gitSha() }, { headers: { "Cache-Control": "no-store" } });
}
