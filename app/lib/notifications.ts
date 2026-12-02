import { formatPrice } from "~/lib/utils";

// ─── Notifications ───
// The Notification model and the one place each Notification Kind's snapshot
// and url are built. Service functions build Notifications and return them
// with their result; the route hands them to `notify()` (notify.server.ts)
// once the write has committed. See docs/adr/0013 and GLOSSARY.md.
//
// This module is pure and has no server imports, because the browser reads the
// same `NotificationData` union from each Knock feed item's `data`.

/**
 * What a Notification says, snapshotted when it is sent so a later rename
 * doesn't change it. Discriminated on `kind`, which is also the Knock
 * workflow key. Every kind carries the `url` its feed row links to.
 */
export type NotificationData =
  | {
      kind: "refund-request-raised";
      url: string;
      buyerName: string;
      courseTitle: string;
      amount: string;
      isTeamLicence: boolean;
    }
  | {
      kind: "refund-request-approved";
      url: string;
      courseTitle: string;
      amount: string;
      isTeamLicence: boolean;
    }
  | {
      kind: "refund-request-declined";
      url: string;
      courseTitle: string;
      /** The Platform Admin's note to the buyer, shown as the excerpt. */
      decisionNote: string | null;
      isTeamLicence: boolean;
    };

export type NotificationKind = NotificationData["kind"];

export type NotificationDataOf<K extends NotificationKind> = Extract<
  NotificationData,
  { kind: K }
>;

export type Recipient = { id: number; name: string };

export type Notification = {
  [K in NotificationKind]: {
    kind: K;
    recipients: Recipient[];
    /** Who caused it. Never one of the recipients. */
    actorId: number | null;
    data: NotificationDataOf<K>;
  };
}[NotificationKind];

/**
 * Builds one Notification. The actor is never a recipient: they are removed,
 * and if nobody is left no Notification is built. Returns a list so a service
 * function can return it as its `notifications` as it stands.
 */
export function buildNotification(
  data: NotificationData,
  recipients: Recipient[],
  actorId: number | null
): Notification[] {
  const others = recipients.filter((recipient) => recipient.id !== actorId);
  if (others.length === 0) return [];

  // `kind` is copied from `data`, so they always match; TypeScript can't
  // correlate the two across the union on its own.
  const notification = { kind: data.kind, recipients: others, actorId, data };
  return [notification as Notification];
}

// ─── Snapshots, one per Notification Kind ───

export function refundRequestRaised(snapshot: {
  buyerName: string;
  courseTitle: string;
  amountPaid: number;
  isTeamLicence: boolean;
}): NotificationDataOf<"refund-request-raised"> {
  return {
    kind: "refund-request-raised",
    url: "/admin/refunds?status=open",
    buyerName: snapshot.buyerName,
    courseTitle: snapshot.courseTitle,
    amount: formatPrice(snapshot.amountPaid),
    isTeamLicence: snapshot.isTeamLicence,
  };
}

/** Where the buyer sees a decided Refund Request on that kind of Purchase. */
function buyerRefundsUrl(isTeamLicence: boolean): string {
  return isTeamLicence ? "/team" : "/settings";
}

// The deciding Platform Admin is never named in either decision.
export function refundRequestApproved(snapshot: {
  courseTitle: string;
  amountPaid: number;
  isTeamLicence: boolean;
}): NotificationDataOf<"refund-request-approved"> {
  return {
    kind: "refund-request-approved",
    url: buyerRefundsUrl(snapshot.isTeamLicence),
    courseTitle: snapshot.courseTitle,
    amount: formatPrice(snapshot.amountPaid),
    isTeamLicence: snapshot.isTeamLicence,
  };
}

export function refundRequestDeclined(snapshot: {
  courseTitle: string;
  decisionNote: string | null;
  isTeamLicence: boolean;
}): NotificationDataOf<"refund-request-declined"> {
  return {
    kind: "refund-request-declined",
    url: buyerRefundsUrl(snapshot.isTeamLicence),
    courseTitle: snapshot.courseTitle,
    decisionNote: snapshot.decisionNote,
    isTeamLicence: snapshot.isTeamLicence,
  };
}
