// PROTOTYPE — throwaway. Three structurally different notification UIs for
// Wayfinder ticket #6. Copy is placeholder (ticket #7 owns the real wording).
import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { Popover } from "radix-ui";
import { toast } from "sonner";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Inbox,
  MessageSquare,
  MessageSquareReply,
  Receipt,
  Star,
  UserPlus,
  X,
  XCircle,
} from "lucide-react";
import { cn } from "~/lib/utils";
import {
  useNotifications,
  timeAgo,
  isToday,
  type Kind,
  type MockNotification,
} from "./mock-store";

// ---------------------------------------------------------------- shared bits

const KIND_META: Record<Kind, { icon: React.ElementType; tint: string; label: string }> = {
  "refund-request-raised": { icon: Receipt, tint: "bg-amber-500/15 text-amber-600", label: "Refunds" },
  "refund-request-approved": { icon: CheckCircle2, tint: "bg-emerald-500/15 text-emerald-600", label: "Refunds" },
  "refund-request-declined": { icon: XCircle, tint: "bg-rose-500/15 text-rose-600", label: "Refunds" },
  "question-asked": { icon: MessageSquare, tint: "bg-sky-500/15 text-sky-600", label: "Questions" },
  "question-answered": { icon: MessageSquareReply, tint: "bg-sky-500/15 text-sky-600", label: "Questions" },
  "course-rated": { icon: Star, tint: "bg-yellow-500/15 text-yellow-600", label: "Ratings" },
  "student-enrolled": { icon: UserPlus, tint: "bg-violet-500/15 text-violet-600", label: "Enrollments" },
};

function Message({ n }: { n: MockNotification }) {
  const b = (s: string) => <span className="font-semibold">{s}</span>;
  switch (n.kind) {
    case "refund-request-raised":
      return <>{b(n.actor!)} requested a refund for {b(n.course)}</>;
    case "refund-request-approved":
      return <>Your refund for {b(n.course)} was approved</>;
    case "refund-request-declined":
      return <>Your refund for {b(n.course)} was declined</>;
    case "question-asked":
      return <>{b(n.actor!)} asked a question in {b(n.lesson!)}</>;
    case "question-answered":
      return <>{b(n.actor!)} replied to your question in {b(n.lesson!)}</>;
    case "course-rated":
      return <>{b(n.actor!)} rated {b(n.course)} {"★".repeat(n.stars!)}{"☆".repeat(5 - n.stars!)}</>;
    case "student-enrolled":
      return <>{b(n.actor!)} enrolled in {b(n.course)} via {n.via}</>;
  }
}

function KindIcon({ kind, className }: { kind: Kind; className?: string }) {
  const { icon: Icon, tint } = KIND_META[kind];
  return (
    <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", tint, className)}>
      <Icon className="size-4" />
    </div>
  );
}

function useFlash(id: number | null) {
  const [flash, setFlash] = useState<number | null>(null);
  useEffect(() => {
    if (id == null) return;
    setFlash(id);
    const t = setTimeout(() => setFlash(null), 1500);
    return () => clearTimeout(t);
  }, [id]);
  return flash;
}

function Badge({ count, className }: { count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <span className={cn("min-w-5 rounded-full bg-primary px-1.5 text-center text-[11px] font-semibold leading-5 text-primary-foreground", className)}>
      {count > 9 ? "9+" : count}
    </span>
  );
}

// ======================================================= A: Sidebar flyout
// Entry point: a "Notifications" row at the top of the sidebar nav with an
// unread count. Opens a full-height panel sliding out from the sidebar's edge.
// Badge counts UNREAD (clears only when items are read). Real-time: the new
// row slides in highlighted and the count ticks up; no toast.

export function VariantASidebarEntry() {
  const { unread } = useNotifications();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          open
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )}
      >
        <Bell className="size-4" />
        Notifications
        <Badge count={unread} className="ml-auto" />
      </button>
      {open && <VariantAPanel onClose={() => setOpen(false)} />}
    </>
  );
}

function VariantAPanel({ onClose }: { onClose: () => void }) {
  const { items, unread, markRead, markAllRead, lastArrivalId } = useNotifications();
  const [tab, setTab] = useState<"all" | "unread">("all");
  const flash = useFlash(lastArrivalId);
  const navigate = useNavigate();
  const shown = tab === "unread" ? items.filter((n) => !n.readAt) : items;
  const groups = [
    { label: "Today", xs: shown.filter((n) => isToday(n.createdAt)) },
    { label: "Earlier", xs: shown.filter((n) => !isToday(n.createdAt)) },
  ].filter((g) => g.xs.length);

  return (
    <>
      <div className="fixed inset-0 left-56 z-30 bg-black/10" onClick={onClose} />
      <aside className="fixed inset-y-0 left-56 z-40 flex w-[400px] flex-col border-r bg-background shadow-xl animate-in slide-in-from-left-4">
        <div className="flex h-14 items-center gap-2 border-b px-4">
          <h2 className="font-semibold">Notifications</h2>
          <button onClick={onClose} className="ml-auto rounded p-1 text-muted-foreground hover:bg-accent">
            <X className="size-4" />
          </button>
        </div>
        <div className="flex items-center gap-1 border-b px-4 py-2 text-sm">
          {(["all", "unread"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn("rounded-full px-3 py-1 capitalize", tab === t ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/60")}
            >
              {t}
              {t === "unread" && unread > 0 && ` (${unread})`}
            </button>
          ))}
          <button
            onClick={markAllRead}
            disabled={!unread}
            className="ml-auto flex items-center gap-1 text-xs text-primary disabled:text-muted-foreground"
          >
            <CheckCheck className="size-3.5" /> Mark all as read
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {groups.length === 0 && (
            <div className="p-10 text-center text-sm text-muted-foreground">You're all caught up.</div>
          )}
          {groups.map((g) => (
            <section key={g.label}>
              <div className="sticky top-0 bg-background/95 px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {g.label}
              </div>
              {g.xs.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    markRead(n.id);
                    onClose();
                    navigate(n.href);
                  }}
                  className={cn(
                    "flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/60",
                    !n.readAt && "bg-primary/5",
                    flash === n.id && "animate-in slide-in-from-top-2 bg-primary/15"
                  )}
                >
                  <KindIcon kind={n.kind} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm leading-snug"><Message n={n} /></div>
                    {n.snippet && (
                      <div className="mt-1 line-clamp-2 border-l-2 pl-2 text-sm text-muted-foreground">{n.snippet}</div>
                    )}
                    <div className="mt-1 text-xs text-muted-foreground">{timeAgo(n.createdAt)} · {n.course}</div>
                  </div>
                  {!n.readAt && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
                </button>
              ))}
            </section>
          ))}
        </div>
      </aside>
    </>
  );
}

// ================================================== B: Header bell popover
// Entry point: a new slim top bar over every page, bell at top-right (the
// shape of Knock's prebuilt NotificationFeedPopover). Badge counts UNSEEN:
// opening the popover clears it even if nothing is read. Compact rows.
// Real-time: bell wiggles and the badge bumps.

export function VariantBHeader() {
  const { items, unseen, unread, markRead, markAllRead, markAllSeen, lastArrivalId } = useNotifications();
  const [open, setOpen] = useState(false);
  const [wiggle, setWiggle] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (lastArrivalId == null) return;
    setWiggle(true);
    const t = setTimeout(() => setWiggle(false), 800);
    return () => clearTimeout(t);
  }, [lastArrivalId]);

  return (
    <header className="flex h-14 shrink-0 items-center justify-end border-b px-6">
      <Popover.Root
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) markAllSeen();
        }}
      >
        <Popover.Trigger asChild>
          <button className={cn("relative rounded-full p-2 hover:bg-accent", wiggle && "animate-bounce")} title="Notifications">
            <Bell className="size-5" />
            {unseen > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                {unseen > 9 ? "9+" : unseen}
              </span>
            )}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={8} className="z-50 w-[360px] rounded-lg border bg-popover text-popover-foreground shadow-lg">
            <div className="flex items-center justify-between border-b px-3 py-2">
              <span className="text-sm font-semibold">Notifications</span>
              <button onClick={markAllRead} disabled={!unread} className="text-xs text-primary disabled:text-muted-foreground">
                Mark all as read
              </button>
            </div>
            <ul className="max-h-[420px] overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => {
                      markRead(n.id);
                      setOpen(false);
                      navigate(n.href);
                    }}
                    className="flex w-full items-start gap-2.5 border-b px-3 py-2.5 text-left last:border-0 hover:bg-accent/60"
                  >
                    <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-sky-500")} />
                    <div className="min-w-0 flex-1">
                      <div className={cn("text-[13px] leading-snug", n.readAt && "text-muted-foreground")}><Message n={n} /></div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">{timeAgo(n.createdAt)}</div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </header>
  );
}

// ================================================= C: Inbox page + toasts
// Entry point: an "Inbox" sidebar link with an unread count, going to a
// dedicated /notifications page with kind filters and per-row read/unread.
// No dropdown at all. Real-time: a toast pops wherever you are, with a "View"
// action; the sidebar count ticks up.

export function VariantCSidebarEntry() {
  const { unread, lastArrivalId, items } = useNotifications();
  const navigate = useNavigate();

  useEffect(() => {
    if (lastArrivalId == null) return;
    const n = items.find((x) => x.id === lastArrivalId);
    if (!n) return;
    toast(<span className="text-sm"><Message n={n} /></span>, {
      icon: <KindIcon kind={n.kind} className="size-6" />,
      action: { label: "View", onClick: () => navigate(n.href) },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastArrivalId]);

  return (
    <NavLink
      to="/notifications"
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        )
      }
    >
      <Inbox className="size-4" />
      Inbox
      <Badge count={unread} className="ml-auto" />
    </NavLink>
  );
}

export function VariantCInboxPage() {
  const { items, unread, markRead, markUnread, markAllRead, lastArrivalId } = useNotifications();
  const flash = useFlash(lastArrivalId);
  const categories = Array.from(new Set(items.map((n) => KIND_META[n.kind].label)));
  const [filter, setFilter] = useState<string>("All");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const shown = items.filter(
    (n) => (filter === "All" || KIND_META[n.kind].label === filter) && (!unreadOnly || !n.readAt)
  );

  return (
    <div className="mx-auto max-w-4xl p-8">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold">Inbox</h1>
          <p className="text-sm text-muted-foreground">{unread} unread of {items.length}</p>
        </div>
        <button
          onClick={markAllRead}
          disabled={!unread}
          className="flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-accent disabled:opacity-50"
        >
          <CheckCheck className="size-4" /> Mark all as read
        </button>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {["All", ...categories].map((c) => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            className={cn("rounded-md border px-3 py-1 text-sm", filter === c ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent")}
          >
            {c}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm">
          <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
          Unread only
        </label>
      </div>
      <div className="divide-y rounded-lg border">
        {shown.length === 0 && <div className="p-10 text-center text-sm text-muted-foreground">Nothing here.</div>}
        {shown.map((n) => (
          <div
            key={n.id}
            className={cn(
              "group grid grid-cols-[auto_1fr_auto] items-start gap-4 p-4",
              !n.readAt && "bg-primary/5",
              flash === n.id && "bg-primary/15"
            )}
          >
            <KindIcon kind={n.kind} />
            <Link to={n.href} onClick={() => markRead(n.id)} className="min-w-0">
              <div className={cn("text-sm", !n.readAt && "font-medium")}><Message n={n} /></div>
              {n.snippet && <div className="mt-1 text-sm text-muted-foreground">“{n.snippet}”</div>}
              <div className="mt-1 text-xs text-muted-foreground">
                {KIND_META[n.kind].label} · {n.course} · {timeAgo(n.createdAt)}
              </div>
            </Link>
            <button
              onClick={() => (n.readAt ? markUnread(n.id) : markRead(n.id))}
              className="text-xs text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100"
            >
              Mark {n.readAt ? "unread" : "read"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
