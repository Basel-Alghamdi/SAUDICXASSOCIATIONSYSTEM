// Central, typed access to environment variables. Never import secrets into client components.
const read = (name: string): string | undefined => {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
};

export const env = {
  supabaseUrl: () => read("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => read("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseServiceRoleKey: () => read("SUPABASE_SERVICE_ROLE_KEY"),
  appBaseUrl: () => (read("APP_BASE_URL") ?? "http://localhost:3000").replace(/\/$/, ""),
  productionUrl: () => read("PRODUCTION_URL")?.replace(/\/$/, ""),
  anthropicApiKey: () => read("ANTHROPIC_API_KEY"),
  anthropicModel: () => read("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5",
  brevoApiKey: () => read("BREVO_API_KEY"),
  brevoFromEmail: () => read("BREVO_FROM_EMAIL"),
  brevoFromName: () => read("BREVO_FROM_NAME") ?? "مدار - جمعية تجربة العميل",
  /** Brevo free plan: 300 emails/day. Campaigns keep headroom for transactional emails. */
  brevoDailyLimit: () => Number(read("BREVO_DAILY_LIMIT") ?? 300) || 300,
  githubOwner: () => read("GITHUB_OWNER"),
  githubRepo: () => read("GITHUB_REPO"),
  githubBotToken: () => read("GITHUB_BOT_TOKEN"),
  githubWebhookSecret: () => read("GITHUB_WEBHOOK_SECRET"),
  techAlertEmail: () => read("TECH_ALERT_EMAIL"),
  maxActiveCodeTickets: () => Number(read("MAX_ACTIVE_CODE_TICKETS") ?? 3) || 3,
  cronSecret: () => read("CRON_SECRET"),
  tapSecretKey: () => read("TAP_SECRET_KEY"),
  elevenLabsApiKey: () => read("ELEVENLABS_API_KEY"),
  elevenLabsAgentId: () => read("ELEVENLABS_AGENT_ID"),
  gitSha: () => read("RAILWAY_GIT_COMMIT_SHA") ?? read("GIT_SHA") ?? "dev",
};

export const isSupabaseConfigured = () =>
  Boolean(env.supabaseUrl() && env.supabaseAnonKey() && env.supabaseServiceRoleKey());
