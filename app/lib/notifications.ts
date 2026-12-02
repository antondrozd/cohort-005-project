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
      kind: "course-rated";
      url: string;
      studentName: string;
      courseTitle: string;
      /** null on a first rating. */
      previousStars: number | null;
      stars: number;
    }
  | {
      kind: "question-asked";
      url: string;
      askerName: string;
      lessonTitle: string;
      courseTitle: string;
      excerpt: string;
    }
  | {
      kind: "question-answered";
      url: string;
      replierName: string;
      replierRole: ReplierRole;
      lessonTitle: string;
      excerpt: string;
    };

/** "instructor" only for the Question's own course Instructor. */
export type ReplierRole = "instructor" | "platform_admin" | null;

export type NotificationKind = NotificationData["kind"];

export type Recipient = { id: number; name: string };

export type Notification = {
  [K in NotificationKind]: {
    kind: K;
    recipients: Recipient[];
    /** Who caused it. Never one of the recipients. */
    actorId: number | null;
    data: Extract<NotificationData, { kind: K }>;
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

  // TypeScript can't see that `kind` and `data` are the same member here.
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
}): Extract<NotificationData, { kind: "refund-request-raised" }> {
  return {
    kind: "refund-request-raised",
    url: "/admin/refunds?status=open",
    buyerName: snapshot.buyerName,
    courseTitle: snapshot.courseTitle,
    amount: formatPrice(snapshot.amountPaid),
    isTeamLicence: snapshot.isTeamLicence,
  };
}

export function courseRated(snapshot: {
  studentName: string;
  courseId: number;
  courseTitle: string;
  previousStars: number | null;
  stars: number;
}): Extract<NotificationData, { kind: "course-rated" }> {
  return {
    kind: "course-rated",
    url: `/instructor/analytics?tab=course&course=${snapshot.courseId}`,
    studentName: snapshot.studentName,
    courseTitle: snapshot.courseTitle,
    previousStars: snapshot.previousStars,
    stars: snapshot.stars,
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
}): Extract<NotificationData, { kind: "question-asked" }> {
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

export function questionAnswered(snapshot: {
  replierName: string;
  replierRole: ReplierRole;
  lessonTitle: string;
  courseSlug: string;
  lessonId: number;
  questionId: number;
  replyBody: string;
}): Extract<NotificationData, { kind: "question-answered" }> {
  return {
    kind: "question-answered",
    url: questionUrl(
      snapshot.courseSlug,
      snapshot.lessonId,
      snapshot.questionId
    ),
    replierName: snapshot.replierName,
    replierRole: snapshot.replierRole,
    lessonTitle: snapshot.lessonTitle,
    excerpt: snapshot.replyBody,
  };
}
