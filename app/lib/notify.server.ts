import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Knock } from "@knocklabs/node";
import type {
  Notification,
  NotificationData,
  NotificationKind,
} from "~/lib/notifications";

// ─── Delivering Notifications ───
// Knock delivers every Notification when KNOCK_SECRET_API_KEY is set. Without
// it (local dev, tests) each one is written to .outbox/notifications/ as a
// JSON file instead. Mirrors mailer.server.ts.
//
// Unlike email, delivery is best effort: a failed or slow send is logged and
// dropped, so the action that caused it still succeeds. No retries, no
// idempotency key. See docs/adr/0013.

const SEND_TIMEOUT_MS = 3000;

/** One Knock workflow trigger. Recipients carry Knock user ids. */
export type Trigger = {
  kind: NotificationKind;
  recipients: { id: string; name: string }[];
  data: NotificationData;
};

export interface NotificationTransport {
  send(trigger: Trigger): Promise<void>;
}

export function knockTransport(secretKey: string): NotificationTransport {
  const knock = new Knock({
    apiKey: secretKey,
    timeout: SEND_TIMEOUT_MS,
    maxRetries: 0,
  });

  return {
    async send(trigger) {
      // Recipients are identified inline: Knock silently drops a trigger for
      // a user it has never seen. No Knock actor is passed.
      await knock.workflows.trigger(trigger.kind, {
        recipients: trigger.recipients,
        data: trigger.data,
      });
    },
  };
}

export function outboxTransport(directory: string): NotificationTransport {
  return {
    async send(trigger) {
      mkdirSync(directory, { recursive: true });
      const file = join(
        directory,
        `${Date.now()}-${trigger.kind}-${randomUUID()}.json`
      );
      writeFileSync(file, JSON.stringify(trigger, null, 2));
    },
  };
}

export function defaultTransport(): NotificationTransport {
  const secretKey = process.env.KNOCK_SECRET_API_KEY;
  return secretKey
    ? knockTransport(secretKey)
    : outboxTransport(join(".outbox", "notifications"));
}

/** The Knock user id for a Cadence user. */
function knockUserId(userId: number): string {
  return String(userId);
}

function toTrigger(notification: Notification): Trigger {
  return {
    kind: notification.kind,
    recipients: notification.recipients.map((recipient) => ({
      id: knockUserId(recipient.id),
      name: recipient.name,
    })),
    data: notification.data,
  };
}

function withTimeout(promise: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timed out after ${ms}ms`)),
      ms
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Sends each Notification, waiting at most a few seconds for each. Call it
 * after the write that caused them has committed. Never throws.
 */
export async function notify(
  notifications: Notification[],
  transport: NotificationTransport = defaultTransport()
): Promise<void> {
  for (const notification of notifications) {
    try {
      await withTimeout(
        transport.send(toTrigger(notification)),
        SEND_TIMEOUT_MS
      );
    } catch (error) {
      console.error(
        `Dropped a ${notification.kind} Notification for ${notification.recipients.length} recipient(s)`,
        error
      );
    }
  }
}
