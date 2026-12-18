// What the on-screen «مدار» cursor is doing right now. A tiny store shared by the page driver (writes) and the
// overlay (reads), outside React so the agent's tools can drive it from anywhere.

export type Aim = "center" | "start";
export type DriverView = {
  active: boolean;
  /** What «مدار» is doing, shown in the bar at the top («يكتب: العنوان»). */
  note: string;
  /** The element the cursor points at (and the ring goes around). */
  target: Element | null;
  aim: Aim;
  /** "armed" = a save/send button waiting for the user's yes (pulses). */
  ring: "focus" | "armed" | null;
  /** Increments on every click: the overlay draws a ripple. */
  clicks: number;
  /** Cursor travel time for the current move. */
  moveMs: number;
};

const IDLE_MS = 60_000; // the glow stays while the user answers «مدار»'s questions

let view: DriverView = { active: false, note: "", target: null, aim: "center", ring: null, clicks: 0, moveMs: 400 };
let stopped = false;
let idle: ReturnType<typeof setTimeout> | null = null;
const subs = new Set<() => void>();

function set(p: Partial<DriverView>) {
  view = { ...view, ...p };
  subs.forEach((f) => f());
}

export class Stopped extends Error {}

export const driver = {
  get: () => view,
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
  /** A page action starts: glow on, cursor visible. */
  begin(note: string) {
    if (idle) clearTimeout(idle);
    idle = null;
    set({ active: true, note });
    if (stopped) throw new Stopped();
  },
  note: (note: string) => set({ note }),
  /** The action finished: keep the glow a while, then fade out. */
  end() {
    if (idle) clearTimeout(idle);
    idle = setTimeout(() => set({ active: false, target: null, ring: null, note: "" }), IDLE_MS);
  },
  point(target: Element | null, aim: Aim, ring: DriverView["ring"], moveMs: number) {
    set({ target, aim, ring, moveMs });
  },
  click: () => set({ clicks: view.clicks + 1 }),
  /** The user pressed «إيقاف»: every running and following page action stops until they speak again. */
  stop() {
    stopped = true;
    if (idle) clearTimeout(idle);
    set({ active: false, target: null, ring: null, note: "" });
  },
  /** A new message from the user: «مدار» may act again. */
  resume() {
    stopped = false;
  },
  check() {
    if (stopped) throw new Stopped();
  },
  isStopped: () => stopped,
};
