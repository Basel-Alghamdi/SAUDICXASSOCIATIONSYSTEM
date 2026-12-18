import { shell } from "./shell";
import { members } from "./members";
import { events } from "./events";
import { campaigns } from "./campaigns";
import { tickets } from "./tickets";
import { chat } from "./chat";
import { v2home } from "./v2home";
import { v2dashboard } from "./v2dashboard";
import { v2members } from "./v2members";
import { v2monitoring } from "./v2monitoring";
import { v2events } from "./v2events";
import { v2tickets } from "./v2tickets";
import { v2settings } from "./v2settings";
import { social } from "./social";

/** All English strings, keyed by their Arabic source. One file per area so they can be edited independently. */
export const EN: Record<string, string> = { ...shell, ...members, ...events, ...campaigns, ...tickets, ...chat, ...v2home, ...v2dashboard, ...v2members, ...v2monitoring, ...v2events, ...v2tickets, ...v2settings, ...social };
