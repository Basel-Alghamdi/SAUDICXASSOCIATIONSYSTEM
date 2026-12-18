export function buildDemoData(today?: Date): {
  organizations: Record<string, unknown>[];
  members: Record<string, unknown>[];
  memberships: Record<string, unknown>[];
};
export function seedDemoMembers(opts: { url: string; serviceKey: string; today?: Date }): Promise<Record<string, number>>;
