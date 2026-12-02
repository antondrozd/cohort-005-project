import { z } from "zod";
import { formatPrice } from "~/lib/utils";

// ─── Notifications ───
// The Notification model and the one place each Notification Kind's snapshot
// and url are built. Service functions build Notifications and return them
// with their result; the route hands them to `notify()` (notify.server.ts)
// once the write has committed. See docs/adr/0013 and GLOSSARY.md.
//
// This module is pure and has no server imports, because the browser reads the
// same `NotificationData` union from each Knock feed item's `data`.

/** "instructor" only for the Question's own course Instructor. */
const replierRoleSchema = z.enum(["instructor", "platform_admin"]).nullable();

/**
 * What a Notification says, snapshotted when it is sent so a later rename
 * doesn't change it. Discriminated on `kind`, which is also the Knock
 * workflow key. Every kind carries the `url` its feed row links to.
 *
 * `NotificationData` is inferred from this schema, so the shape the server
 * sends and the shape the browser parses back out of a feed item can't drift.
 */
const notificationDataSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("refund-request-raised"),
    url: z.string(),
    buyerName: z.string(),
    courseTitle: z.string(),
    amount: z.string(),
    isTeamLicence: z.boolean(),
  }),
  z.object({
    kind: z.literal("course-rated"),
    url: z.string(),
    studentName: z.string(),
    courseTitle: z.string(),
    /** null on a first rating. */
    previousStars: z.number().nullable(),
    stars: z.number(),
  }),
  z.object({
    kind: z.literal("question-asked"),
    url: z.string(),
    askerName: z.string(),
    lessonTitle: z.string(),
    courseTitle: z.string(),
    excerpt: z.string(),
  }),
  z.object({
    kind: z.literal("question-answered"),
    url: z.string(),
    replierName: z.string(),
    replierRole: replierRoleSchema,
    lessonTitle: z.string(),
    excerpt: z.string(),
  }),
  z.object({
    kind: z.literal("refund-request-approved"),
    url: z.string(),
    courseTitle: z.string(),
    amount: z.string(),
    isTeamLicence: z.boolean(),
  }),
  z.object({
    kind: z.literal("refund-request-declined"),
    url: z.string(),
    courseTitle: z.string(),
    /** The Platform Admin's note to the buyer, shown as the excerpt. */
    decisionNote: z.string().nullable(),
    isTeamLicence: z.boolean(),
  }),
  z.object({
    kind: z.literal("student-enrolled"),
    url: z.string(),
    studentName: z.string(),
    courseTitle: z.string(),
  }),
]);

export type NotificationData = z.infer<typeof notificationDataSchema>;

export type ReplierRole = z.infer<typeof replierRoleSchema>;

export type NotificationKind = NotificationData["kind"];

/**
 * A Knock feed item's `data`, or null when this build doesn't know its shape
 * (an older or test payload).
 */
export function parseNotificationData(raw: unknown): NotificationData | null {
  const result = notificationDataSchema.safeParse(raw);
  return result.success ? result.data : null;
}

export type Recipient = { id: number; name: string };

/** The Knock user id for a Cadence user, on the server and in the browser. */
export function knockUserId(userId: number): string {
  return String(userId);
}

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

// ─── Refunds ───

/** Where the buyer sees a decided Refund Request on that kind of Purchase. */
function buyerRefundsUrl(isTeamLicence: boolean): string {
  return isTeamLicence ? "/team" : "/settings";
}

// The deciding Platform Admin is never named in either decision.
export function refundRequestApproved(snapshot: {
  courseTitle: string;
  amountPaid: number;
  isTeamLicence: boolean;
}): Extract<NotificationData, { kind: "refund-request-approved" }> {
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
}): Extract<NotificationData, { kind: "refund-request-declined" }> {
  return {
    kind: "refund-request-declined",
    url: buyerRefundsUrl(snapshot.isTeamLicence),
    courseTitle: snapshot.courseTitle,
    decisionNote: snapshot.decisionNote,
    isTeamLicence: snapshot.isTeamLicence,
  };
}

// ─── Enrollments ───

/** The same whichever way the Enrollment came. The amount paid is left out. */
export function studentEnrolled(snapshot: {
  studentName: string;
  courseId: number;
  courseTitle: string;
}): Extract<NotificationData, { kind: "student-enrolled" }> {
  return {
    kind: "student-enrolled",
    url: `/instructor/${snapshot.courseId}/students`,
    studentName: snapshot.studentName,
    courseTitle: snapshot.courseTitle,
  };
}
