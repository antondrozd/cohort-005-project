// PROTOTYPE — throwaway. Wayfinder ticket #6 "How should notifications look
// and behave in the app?". In-memory stand-in for a Knock feed: no network,
// no persistence. Reload to reset.
import { createContext, useContext, useState, useCallback } from "react";
import { UserRole } from "~/db/schema";

export type Kind =
  | "refund-request-raised"
  | "refund-request-approved"
  | "refund-request-declined"
  | "question-asked"
  | "question-answered"
  | "course-rated"
  | "student-enrolled";

export interface MockNotification {
  id: number;
  kind: Kind;
  actor: string | null;
  course: string;
  lesson?: string;
  snippet?: string;
  stars?: number;
  via?: string;
  href: string;
  createdAt: number;
  seenAt: number | null;
  readAt: number | null;
}

export const VARIANTS = ["A", "B", "C"] as const;
export type Variant = (typeof VARIANTS)[number];
export const VARIANT_NAMES: Record<Variant, string> = {
  A: "Sidebar flyout",
  B: "Header bell popover",
  C: "Inbox page + toasts",
};

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

let nextId = 1000; // seeded items use stable ids so SSR and hydration agree
function make(
  n: Omit<MockNotification, "id" | "seenAt" | "readAt" | "createdAt">,
  ago: number,
  read = false
): MockNotification {
  const createdAt = Date.now() - ago;
  return {
    ...n,
    id: nextId++,
    createdAt,
    seenAt: read ? createdAt : null,
    readAt: read ? createdAt : null,
  };
}

const T = {
  ts: "Introduction to TypeScript",
  api: "Building REST APIs with Node.js",
  ds: "Design Systems with Tailwind",
};

const POOL: Record<UserRole, Omit<MockNotification, "id" | "seenAt" | "readAt" | "createdAt">[]> = {
  [UserRole.Admin]: [
    { kind: "refund-request-raised", actor: "Emma Wilson", course: T.ts, href: "/admin/refunds" },
    { kind: "refund-request-raised", actor: "Acme Corp (Team Licence, 12 Seats)", course: T.api, href: "/admin/refunds" },
    { kind: "refund-request-raised", actor: "Liam Thompson", course: T.ds, href: "/admin/refunds" },
    { kind: "question-answered", actor: "Sarah Chen", course: T.ts, lesson: "Generics in Practice", snippet: "Good catch — the constraint should be `extends object`, I'll fix the slide.", href: "/courses/introduction-to-typescript" },
  ],
  [UserRole.Instructor]: [
    { kind: "question-asked", actor: "James Park", course: T.api, lesson: "Setting Up Express", snippet: "Why does the server hang when I forget to call next() in middleware?", href: "/courses/building-rest-apis-with-nodejs/lessons/21" },
    { kind: "student-enrolled", actor: "Olivia Martinez", course: T.api, via: "Individual Purchase", href: "/instructor/2/students" },
    { kind: "course-rated", actor: "Liam Thompson", course: T.api, stars: 4, href: "/instructor/2" },
    { kind: "student-enrolled", actor: "Noah Kim", course: T.api, via: "a Seat from Acme Corp", href: "/instructor/2/students" },
    { kind: "question-asked", actor: "Emma Wilson", course: T.api, lesson: "HTTP Methods and Status Codes", snippet: "Should a failed validation be 400 or 422?", href: "/courses/building-rest-apis-with-nodejs/lessons/22" },
    { kind: "course-rated", actor: "Olivia Martinez", course: T.api, stars: 2, href: "/instructor/2" },
  ],
  [UserRole.Student]: [
    { kind: "question-answered", actor: "Marcus Johnson", course: T.api, lesson: "Setting Up Express", snippet: "Every middleware must either respond or call next() — otherwise the request just sits there.", href: "/courses/building-rest-apis-with-nodejs/lessons/21" },
    { kind: "refund-request-approved", actor: null, course: T.ds, href: "/courses/design-systems-with-tailwind" },
    { kind: "question-answered", actor: "Olivia Martinez", course: T.api, lesson: "HTTP Methods and Status Codes", snippet: "I had the same issue, 422 worked for me with the validator.", href: "/courses/building-rest-apis-with-nodejs/lessons/22" },
    { kind: "refund-request-declined", actor: null, course: T.ts, href: "/courses/introduction-to-typescript" },
  ],
};

function seed(role: UserRole): MockNotification[] {
  const p = POOL[role];
  const agos = [4 * MIN, 50 * MIN, 3 * HOUR, 1 * DAY + 2 * HOUR, 3 * DAY, 6 * DAY];
  return p.map((n, i) => ({ ...make(n, agos[i] ?? 7 * DAY, i >= 2), id: i + 1 })).sort((a, b) => b.createdAt - a.createdAt);
}

interface Store {
  role: UserRole;
  items: MockNotification[];
  unread: number;
  unseen: number;
  markRead: (id: number) => void;
  markUnread: (id: number) => void;
  markAllRead: () => void;
  markAllSeen: () => void;
  simulateArrival: () => MockNotification;
  lastArrivalId: number | null;
}

const Ctx = createContext<Store | null>(null);

export function NotificationsPrototypeProvider({
  role,
  children,
}: {
  role: UserRole;
  children: React.ReactNode;
}) {
  const [state, setState] = useState(() => ({ role, items: seed(role) }));
  const [lastArrivalId, setLastArrivalId] = useState<number | null>(null);

  // Re-seed when the DevUI switches to a user with a different role.
  const items = state.role === role ? state.items : seed(role);
  if (state.role !== role) setState({ role, items });

  const update = useCallback(
    (fn: (items: MockNotification[]) => MockNotification[]) =>
      setState((s) => ({ ...s, items: fn(s.items) })),
    []
  );

  const now = () => Date.now();
  const store: Store = {
    role,
    items,
    unread: items.filter((n) => !n.readAt).length,
    unseen: items.filter((n) => !n.seenAt).length,
    markRead: (id) =>
      update((xs) => xs.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? now(), seenAt: n.seenAt ?? now() } : n))),
    markUnread: (id) => update((xs) => xs.map((n) => (n.id === id ? { ...n, readAt: null } : n))),
    markAllRead: () => update((xs) => xs.map((n) => ({ ...n, readAt: n.readAt ?? now(), seenAt: n.seenAt ?? now() }))),
    markAllSeen: () => update((xs) => xs.map((n) => ({ ...n, seenAt: n.seenAt ?? now() }))),
    simulateArrival: () => {
      const p = POOL[role];
      const n = make(p[Math.floor(Math.random() * p.length)], 0);
      update((xs) => [n, ...xs]);
      setLastArrivalId(n.id);
      return n;
    },
    lastArrivalId,
  };

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useNotifications() {
  const s = useContext(Ctx);
  if (!s) throw new Error("NotificationsPrototypeProvider missing");
  return s;
}

export function timeAgo(t: number) {
  const d = Date.now() - t;
  if (d < MIN) return "just now";
  if (d < HOUR) return `${Math.floor(d / MIN)}m ago`;
  if (d < DAY) return `${Math.floor(d / HOUR)}h ago`;
  return `${Math.floor(d / DAY)}d ago`;
}

export function isToday(t: number) {
  return new Date(t).toDateString() === new Date().toDateString();
}
