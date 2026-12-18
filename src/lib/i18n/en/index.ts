import { shell } from "./shell";
import { members } from "./members";
import { events } from "./events";
import { campaigns } from "./campaigns";
import { tickets } from "./tickets";
import { chat } from "./chat";

/** All English strings, keyed by their Arabic source. One file per area so they can be edited independently. */
export const EN: Record<string, string> = { ...shell, ...members, ...events, ...campaigns, ...tickets, ...chat };
