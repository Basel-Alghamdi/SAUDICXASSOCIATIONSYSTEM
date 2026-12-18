import {
  Award, CalendarDays, ChartColumn, CreditCard, Globe, History, House, IdCard, Inbox, ListTodo, Megaphone, Menu, Plus, Radar, Sparkles, Ticket, Users,
  type LucideIcon,
} from "lucide-react";

/** Line icons for navigation (lucide, ISC). Keys are what nav items carry instead of emojis. */
export const NAV_ICONS = {
  home: House,
  madar: Sparkles,
  dashboard: ChartColumn,
  members: Users,
  monitoring: Radar,
  events: CalendarDays,
  applications: IdCard,
  tickets: Inbox,
  mine: ListTodo,
  new: Plus,
  campaigns: Megaphone,
  plans: CreditCard,
  certificate: Award,
  audit: History,
  more: Menu,
  web: Globe,
  ticket: Ticket,
} satisfies Record<string, LucideIcon>;

export type NavIconName = keyof typeof NAV_ICONS;

export function NavIcon({ name, className = "size-5" }: { name: NavIconName; className?: string }) {
  const Icon = NAV_ICONS[name];
  return <Icon aria-hidden className={className} strokeWidth={1.75} />;
}
