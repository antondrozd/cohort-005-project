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
      kind: "question-asked";
      url: string;
      askerName: string;
      lessonTitle: string;
      courseTitle: string;
      excerpt: string;
    };

export type NotificationKind = NotificationData["kind"];

/** The snapshot of one Notification Kind. */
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

  // `kind` always matches `data.kind`, which TS can't follow through a union.
  return [
    { kind: data.kind, recipients: others, actorId, data } as Notification,
  ];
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

// ─── Questions ───

/** Where a Question sits on its lesson page; the card carries this anchor. */
export function questionUrl(
  courseSlug: string,
  lessonId: number,
  questionId: number
): string {
  return `/courses/${courseSlug}/lessons/${lessonId}#question-${questionId}`;
}

export function questionAsked(snapshot: {
  askerName: string;
  lessonTitle: string;
  courseTitle: string;
  courseSlug: string;
  lessonId: number;
  questionId: number;
  questionBody: string;
}): NotificationDataOf<"question-asked"> {
  return {
    kind: "question-asked",
    url: questionUrl(
      snapshot.courseSlug,
      snapshot.lessonId,
      snapshot.questionId
    ),
    askerName: snapshot.askerName,
    lessonTitle: snapshot.lessonTitle,
    courseTitle: snapshot.courseTitle,
    excerpt: snapshot.questionBody,
  };
}
