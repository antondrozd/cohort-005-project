import type { NotificationData } from "~/lib/notifications";

// ─── Notification copy ───
// What each Notification Kind says in the feed, as plain and bold runs plus an
// optional one-line excerpt. The feed row only renders these segments; Knock's
// own templates and `blocks` are ignored.

export type Segment = { text: string; bold: boolean };

export type NotificationMessage = {
  segments: Segment[];
  excerpt: string | null;
};

const bold = (text: string): Segment => ({ text, bold: true });
const plain = (text: string): Segment => ({ text, bold: false });

export function describeNotification(
  data: NotificationData
): NotificationMessage {
  switch (data.kind) {
    case "refund-request-raised":
      return {
        segments: [
          bold(data.buyerName),
          plain(" asked for a refund of "),
          bold(data.amount),
          plain(" on "),
          bold(data.courseTitle),
          ...(data.isTeamLicence ? [plain(" (Team Licence)")] : []),
        ],
        excerpt: null,
      };

    case "course-rated":
      return {
        segments:
          data.previousStars === null
            ? [
                bold(data.studentName),
                plain(" rated "),
                bold(data.courseTitle),
                plain(` ${data.stars}★`),
              ]
            : [
                bold(data.studentName),
                plain(" changed their rating of "),
                bold(data.courseTitle),
                plain(` from ${data.previousStars}★ to ${data.stars}★`),
              ],
        excerpt: null,
      };
    case "question-asked":
      return {
        segments: [
          bold(data.askerName),
          plain(" asked a question on "),
          bold(data.lessonTitle),
          plain(" in "),
          bold(data.courseTitle),
        ],
        excerpt: data.excerpt,
      };

    case "question-answered":
      return {
        segments: [
          bold(data.replierName + replierMark[data.replierRole ?? "none"]),
          plain(" replied to your question on "),
          bold(data.lessonTitle),
        ],
        excerpt: data.excerpt,
      };

    case "refund-request-approved":
      return {
        segments: [
          plain("Your refund request for "),
          bold(data.courseTitle),
          plain(" was approved: "),
          bold(data.amount),
          plain(" is on its way back to you."),
        ],
        excerpt: null,
      };

    case "refund-request-declined":
      return {
        segments: [
          plain("Your refund request for "),
          bold(data.courseTitle),
          plain(" was declined."),
        ],
        excerpt: data.decisionNote,
      };

    case "student-enrolled":
      return {
        segments: [
          bold(data.studentName),
          plain(" enrolled in "),
          bold(data.courseTitle),
        ],
        excerpt: null,
      };
  }
}

const replierMark = {
  instructor: " (Instructor)",
  platform_admin: " (Platform Admin)",
  none: "",
};
