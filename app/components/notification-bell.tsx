import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
import { Popover } from "radix-ui";
import { Bell } from "lucide-react";
import {
  KnockFeedProvider,
  KnockProvider,
  useKnockFeed,
  useNotificationStore,
} from "@knocklabs/react-core";
import type { FeedItem } from "@knocklabs/client";
import type { NotificationData } from "~/lib/notifications";
import {
  describeNotification,
  type NotificationMessage,
} from "~/lib/notification-copy";
import { refreshKnockToken } from "~/lib/knock-token";
import { cn, formatRelativeTime } from "~/lib/utils";

// ─── Notification bell ───
// The bell and popover feed in the top bar, on Knock's headless hooks and
// Cadence's own UI. Each row is rendered from the item's `data` through
// describeNotification; Knock's `blocks` are ignored. Not covered by automated
// tests in v1: checked by hand in the running app. See docs/adr/0013.

export type KnockConfig = {
  publicKey: string;
  feedChannelId: string;
  userToken: string;
};

const PAGE_SIZE = 20;
const ARRIVAL_ANIMATION_MS = 1000;

export function NotificationBell({
  knock,
  userId,
}: {
  knock: KnockConfig;
  userId: number;
}) {
  // The Knock client opens a websocket, so the feed only mounts in the browser.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const revalidator = useRevalidator();
  const knockUserId = String(userId);

  // The layout loader mints a new token on every navigation. Passing each one
  // to KnockProvider would re-authenticate and refetch the feed on every page,
  // racing in-flight writes such as a row's markAsRead. So the first token is
  // kept until it is about to expire, and a loader token is only taken after
  // a refresh failed and asked the layout for one.
  const [userToken, setUserToken] = useState(knock.userToken);
  const awaitingLoaderToken = useRef(false);
  useEffect(() => {
    if (!awaitingLoaderToken.current) return;
    awaitingLoaderToken.current = false;
    setUserToken(knock.userToken);
  }, [knock.userToken]);

  // A token for a different user is never handed over: on a 401 or a
  // mismatch, revalidate the layout instead, which removes the bell or
  // remounts it (keyed on the user id in the layout) as the right user.
  const onUserTokenExpiring = useCallback(async () => {
    const token = await refreshKnockToken(knockUserId);
    if (token) return token;
    awaitingLoaderToken.current = true;
    void revalidator.revalidate();
  }, [knockUserId, revalidator]);

  if (!mounted) return <BellButton unseen={0} animating={false} disabled />;

  return (
    <KnockProvider
      key={knockUserId}
      apiKey={knock.publicKey}
      user={{ id: knockUserId }}
      userToken={userToken}
      onUserTokenExpiring={onUserTokenExpiring}
    >
      <KnockFeedProvider
        feedId={knock.feedChannelId}
        defaultFeedOptions={{ page_size: PAGE_SIZE }}
      >
        <Feed />
      </KnockFeedProvider>
    </KnockProvider>
  );
}

function Feed() {
  const { feedClient } = useKnockFeed();
  const { items, metadata, pageInfo, networkStatus } =
    useNotificationStore(feedClient);
  const [open, setOpen] = useState(false);
  const [animating, setAnimating] = useState(false);
  const navigate = useNavigate();

  // Fetch on mount, and again on returning to the tab: seen and read changes
  // made in another tab aren't pushed over the websocket.
  useEffect(() => {
    void feedClient.fetch();
    const onVisible = () => {
      if (document.visibilityState === "visible") void feedClient.fetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [feedClient]);

  // Real-time arrivals update the badge (through the store) and animate the
  // bell briefly. No toast. With the popover open they are seen already.
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onArrival = () => {
      if (openRef.current) {
        void feedClient.markAllAsSeen().then(() => feedClient.fetch());
        return;
      }
      setAnimating(true);
      clearTimeout(timer);
      timer = setTimeout(() => setAnimating(false), ARRIVAL_ANIMATION_MS);
    };
    feedClient.on("items.received.realtime", onArrival);
    return () => {
      feedClient.off("items.received.realtime", onArrival);
      clearTimeout(timer);
    };
  }, [feedClient]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next && metadata.unseen_count > 0) {
      // Refetch after the bulk update so the store matches Knock.
      void feedClient.markAllAsSeen().then(() => feedClient.fetch());
    }
  }

  function onSelect(item: FeedItem) {
    if (!item.read_at) void feedClient.markAsRead(item);
    setOpen(false);
    const url = (item.data as NotificationData | null)?.url;
    if (url) navigate(url);
  }

  const loadingMore = networkStatus === "fetchMore";

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <BellButton unseen={metadata.unseen_count} animating={animating} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[360px] max-w-[calc(100vw-16px)] rounded-lg border bg-popover text-popover-foreground shadow-lg"
        >
          <div className="flex items-center justify-between border-b px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            <button
              type="button"
              onClick={() => void feedClient.markAllAsRead()}
              disabled={metadata.unread_count === 0}
              className="text-xs font-medium text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
            >
              Mark all as read
            </button>
          </div>
          <ul className="max-h-[420px] overflow-y-auto">
            {items.length === 0 && (
              <li className="px-3 py-8 text-center text-sm text-muted-foreground">
                No notifications yet
              </li>
            )}
            {items.map((item) => (
              <li key={item.id}>
                <Row item={item} onSelect={() => onSelect(item)} />
              </li>
            ))}
            {pageInfo.after && (
              <LoadMore
                key={pageInfo.after}
                onVisible={() => {
                  if (!loadingMore) void feedClient.fetchNextPage();
                }}
              />
            )}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function BellButton({
  unseen,
  animating,
  disabled,
  ...props
}: {
  unseen: number;
  animating: boolean;
  disabled?: boolean;
} & React.ComponentProps<"button">) {
  const label =
    unseen > 0 ? `Notifications, ${unseen} unseen` : "Notifications";
  return (
    <button
      type="button"
      aria-label={label}
      title="Notifications"
      disabled={disabled}
      className={cn(
        "relative rounded-full p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
        animating && "animate-bounce"
      )}
      {...props}
    >
      <Bell className="size-5" />
      {unseen > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
          {unseen > 99 ? "99+" : unseen}
        </span>
      )}
    </button>
  );
}

function Row({ item, onSelect }: { item: FeedItem; onSelect: () => void }) {
  const message = describe(item);
  const read = !!item.read_at;
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-start gap-2.5 border-b px-3 py-2.5 text-left hover:bg-accent/60"
    >
      <span
        aria-label={read ? undefined : "Unread"}
        className={cn(
          "mt-1.5 size-2 shrink-0 rounded-full",
          read ? "bg-transparent" : "bg-sky-500"
        )}
      />
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "text-[13px] leading-snug",
            read && "text-muted-foreground"
          )}
        >
          {message.segments.map((segment, index) =>
            segment.bold ? (
              <strong key={index} className="font-semibold">
                {segment.text}
              </strong>
            ) : (
              <span key={index}>{segment.text}</span>
            )
          )}
        </div>
        {message.excerpt && (
          <div className="truncate text-xs text-muted-foreground">
            {message.excerpt}
          </div>
        )}
        <div
          className="mt-0.5 text-[11px] text-muted-foreground"
          suppressHydrationWarning
        >
          {formatRelativeTime(item.inserted_at)}
        </div>
      </div>
    </button>
  );
}

/**
 * The row's copy. A feed item whose data this build doesn't know (an older
 * or test payload) gets a plain fallback instead of breaking the feed.
 */
function describe(item: FeedItem): NotificationMessage {
  const data = item.data as NotificationData | null;
  try {
    const message = data ? describeNotification(data) : undefined;
    if (message) return message;
  } catch {
    // fall through
  }
  return { segments: [{ text: "New notification", bold: false }], excerpt: null };
}

// Older Notifications load when the bottom of the list scrolls into view.
function LoadMore({ onVisible }: { onVisible: () => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const onVisibleRef = useRef(onVisible);
  onVisibleRef.current = onVisible;
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) onVisibleRef.current();
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <li
      ref={ref}
      className="px-3 py-2 text-center text-xs text-muted-foreground"
    >
      Loading…
    </li>
  );
}
