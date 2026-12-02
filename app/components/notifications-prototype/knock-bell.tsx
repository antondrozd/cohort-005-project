// PROTOTYPE (throwaway, Wayfinder: "Does the notification feed work against real Knock?").
// The bell-and-popover from "How should notifications look and behave in the app?", rebuilt
// on Knock's headless hooks against the real Development environment. Rows are rendered by
// Cadence from item.data. Auth is the public key + user id (enhanced security still OFF):
// the real choice belongs to "How does the browser authenticate to a user's Knock feed?".
import { useEffect, useRef, useState } from "react";
import { useNavigate, useFetcher } from "react-router";
import { Popover } from "radix-ui";
import { Bell } from "lucide-react";
import {
  KnockProvider,
  KnockFeedProvider,
  useKnockFeed,
  useNotificationStore,
} from "@knocklabs/react-core";
import type { FeedItem } from "@knocklabs/client";
import { cn } from "~/lib/utils";
import { KINDS, type NotificationData } from "./kinds";

type Config = { publicKey: string; feedId: string };
type User = { id: number; name: string };

export function KnockTopBar({ config, user }: { config: Config | null; user: User | null }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!user) return null;
  return (
    <header className="flex h-14 shrink-0 items-center justify-end gap-3 border-b px-6">
      {!config ? (
        <span className="text-xs text-rose-600">KNOCK_PUBLIC_API_KEY / KNOCK_FEED_CHANNEL_ID missing</span>
      ) : mounted ? (
        <KnockProvider key={user.id} apiKey={config.publicKey} user={{ id: String(user.id) }} logLevel="debug">
          <KnockFeedProvider
            feedId={config.feedId}
            defaultFeedOptions={{ page_size: 5, __experimentalCrossBrowserUpdates: new URLSearchParams(window.location.search).has("xtab") }}
          >
            <Bell_ />
            <DebugPanel userId={user.id} />
          </KnockFeedProvider>
        </KnockProvider>
      ) : (
        <Bell className="size-5 opacity-40" />
      )}
    </header>
  );
}

function Bell_() {
  const { feedClient } = useKnockFeed();
  const { items, metadata, pageInfo, networkStatus } = useNotificationStore(feedClient);
  const [open, setOpen] = useState(false);
  const [wiggle, setWiggle] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    feedClient.fetch();
  }, [feedClient]);

  // Real-time: badge only, plus a brief bell animation.
  // MITIGATION (race): an arrival while the popover is open is seen by definition.
  const openRef = useRef(false);
  openRef.current = open;
  useEffect(() => {
    const onRealtime = () => {
      if (openRef.current) return void feedClient.markAllAsSeen().then(() => feedClient.fetch());
      setWiggle(true);
      setTimeout(() => setWiggle(false), 800);
    };
    feedClient.on("items.received.realtime", onRealtime);
    return () => feedClient.off("items.received.realtime", onRealtime);
  }, [feedClient]);

  // MITIGATION (cross-tab): seen/read changes in another tab aren't pushed, so refetch on return.
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && feedClient.fetch();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [feedClient]);

  const unseen = metadata.unseen_count;

  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) feedClient.markAllAsSeen().then(() => feedClient.fetch()); // MITIGATION (race): reconcile after the bulk op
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
            <button
              onClick={() => feedClient.markAllAsRead()}
              disabled={!metadata.unread_count}
              className="text-xs text-primary disabled:text-muted-foreground"
            >
              Mark all as read
            </button>
          </div>
          <ul className="max-h-[420px] overflow-y-auto">
            {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No notifications yet</li>}
            {items.map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => {
                    if (!item.read_at) feedClient.markAsRead(item);
                    setOpen(false);
                    const url = (item.data as NotificationData | null)?.url;
                    if (url) navigate(url);
                  }}
                  className="flex w-full items-start gap-2.5 border-b px-3 py-2.5 text-left last:border-0 hover:bg-accent/60"
                >
                  <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", item.read_at ? "bg-transparent" : "bg-sky-500")} />
                  <div className="min-w-0 flex-1">
                    <Row item={item} />
                    <div className="mt-0.5 text-[11px] text-muted-foreground">{timeAgo(item.inserted_at)}</div>
                  </div>
                </button>
              </li>
            ))}
            {pageInfo.after && (
              <LoadMore key={pageInfo.after} onVisible={() => networkStatus !== "fetchMore" && feedClient.fetchNextPage()} />
            )}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// Older items load as the bottom of the list scrolls into view.
function LoadMore({ onVisible }: { onVisible: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && onVisible());
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return <li ref={ref} className="px-3 py-2 text-center text-xs text-muted-foreground">Loading…</li>;
}

// Per-kind rendering from the typed data snapshot. Copy from the kinds ticket.
function Row({ item }: { item: FeedItem }) {
  const d = item.data as NotificationData | null;
  const muted = !!item.read_at;
  const B = ({ children }: { children: React.ReactNode }) => <strong className="font-semibold">{children}</strong>;
  let message: React.ReactNode;
  let excerpt: string | null = null;
  switch (d?.kind) {
    case "refund-request-raised":
      message = <><B>{d.buyerName}</B> asked for a refund of <B>{d.amount}</B> on <B>{d.courseTitle}</B>{d.isTeamLicence ? " (Team Licence)" : ""}</>;
      break;
    case "refund-request-approved":
      message = <>Your refund request for <B>{d.courseTitle}</B> was approved: <B>{d.amount}</B> is on its way back to you</>;
      break;
    case "refund-request-declined":
      message = <>Your refund request for <B>{d.courseTitle}</B> was declined</>;
      excerpt = d.decisionNote;
      break;
    case "question-asked":
      message = <><B>{d.askerName}</B> asked a question on <B>{d.lessonTitle}</B> in <B>{d.courseTitle}</B></>;
      excerpt = d.excerpt;
      break;
    case "question-answered":
      message = <><B>{d.replierName}{d.replierMark ? ` (${d.replierMark})` : ""}</B> replied to your question on <B>{d.lessonTitle}</B></>;
      excerpt = d.excerpt;
      break;
    case "course-rated":
      message = d.oldStars == null
        ? <><B>{d.studentName}</B> rated <B>{d.courseTitle}</B> {d.newStars}★</>
        : <><B>{d.studentName}</B> changed their rating of <B>{d.courseTitle}</B> from {d.oldStars}★ to {d.newStars}★</>;
      break;
    case "student-enrolled":
      message = <><B>{d.studentName}</B> enrolled in <B>{d.courseTitle}</B></>;
      break;
    default:
      // Unknown/legacy payload (e.g. the smoke-test message): fall back to Knock's rendered block.
      message = <span className="italic" dangerouslySetInnerHTML={{ __html: (item.blocks[0] as { rendered?: string })?.rendered ?? "(unrenderable)" }} />;
  }
  return (
    <>
      <div className={cn("text-[13px] leading-snug", muted && "text-muted-foreground")}>{message}</div>
      {excerpt && <div className="truncate text-xs text-muted-foreground">{excerpt}</div>}
    </>
  );
}

// ------------------------------------------------------------------ prototype-only debug panel

function DebugPanel({ userId }: { userId: number }) {
  const { feedClient, knock } = useKnockFeed();
  const { items, metadata, networkStatus } = useNotificationStore(feedClient);
  const fetcher = useFetcher();
  const [log, setLog] = useState<string[]>([]);
  const [delay, setDelay] = useState(0);
  const [recipient, setRecipient] = useState("");
  const startRef = useRef<number>(0);

  useEffect(() => {
    const onAny = (e: unknown) => {
      const name = (e as { type?: string } | undefined)?.type ?? "event";
      setLog((l) => [`${new Date().toLocaleTimeString()} ${name}${startRef.current ? ` (+${Date.now() - startRef.current}ms since click)` : ""}`, ...l].slice(0, 6));
    };
    const onRealtime = () => onAny({ type: "items.received.realtime" });
    feedClient.on("items.received.realtime", onRealtime);
    return () => feedClient.off("items.received.realtime", onRealtime);
  }, [feedClient]);

  return (
    <div className="fixed bottom-4 left-1/2 z-50 w-[min(760px,calc(100vw-32px))] -translate-x-1/2 rounded-lg border bg-background/95 p-3 font-mono text-[11px] shadow-xl">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <b>PROTOTYPE · real Knock</b>
        <span>knock user {knock.userId} (cadence {userId})</span>
        <span>unseen {metadata.unseen_count} · unread {metadata.unread_count} · total {metadata.total_count} · loaded {items.length}</span>
        <span>net {networkStatus}</span>
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-1">
        <label>delay <select value={delay} onChange={(e) => setDelay(Number(e.target.value))} className="border bg-background">
          <option value={0}>0s</option><option value={5000}>5s</option><option value={15000}>15s</option>
        </select></label>
        <label>to user id <input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="me" className="w-12 border bg-background px-1" /></label>
        {KINDS.map((k) => (
          <button
            key={k}
            className="rounded border px-1.5 py-0.5 hover:bg-accent"
            onClick={() => {
              startRef.current = Date.now() + delay;
              fetcher.submit({ kind: k, delayMs: delay, recipientId: recipient }, { method: "post", action: "/api/notifications-prototype" });
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="text-muted-foreground">last trigger: {fetcher.data ? JSON.stringify(fetcher.data) : "—"}</div>
      {log.map((l, i) => <div key={i}>{l}</div>)}
    </div>
  );
}

function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
