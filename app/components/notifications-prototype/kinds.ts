// PROTOTYPE (throwaway, Wayfinder: "Does the notification feed work against real Knock?").
// The typed per-kind `data` snapshot decided in "How does Cadence trigger Knock workflows?",
// with the fields from "What does each v1 Notification Kind say, and where does it link?".

export type NotificationData =
  | {
      kind: "refund-request-raised";
      url: string;
      buyerName: string;
      amount: string;
      courseTitle: string;
      isTeamLicence: boolean;
    }
  | { kind: "refund-request-approved"; url: string; courseTitle: string; amount: string }
  | { kind: "refund-request-declined"; url: string; courseTitle: string; decisionNote: string | null }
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
      replierMark: "Instructor" | "Platform Admin" | null;
      lessonTitle: string;
      excerpt: string;
    }
  | {
      kind: "course-rated";
      url: string;
      studentName: string;
      courseTitle: string;
      oldStars: number | null;
      newStars: number;
    }
  | { kind: "student-enrolled"; url: string; studentName: string; courseTitle: string };

export type NotificationKind = NotificationData["kind"];

export const KINDS: NotificationKind[] = [
  "refund-request-raised",
  "refund-request-approved",
  "refund-request-declined",
  "question-asked",
  "question-answered",
  "course-rated",
  "student-enrolled",
];

export function sampleData(kind: NotificationKind, n: number): NotificationData {
  switch (kind) {
    case "refund-request-raised":
      return { kind, url: "/admin/refunds?status=open", buyerName: "Ada Lovelace", amount: "$49.00", courseTitle: `Intro to Loops #${n}`, isTeamLicence: n % 2 === 0 };
    case "refund-request-approved":
      return { kind, url: "/settings", courseTitle: `Intro to Loops #${n}`, amount: "$49.00" };
    case "refund-request-declined":
      return { kind, url: "/settings", courseTitle: `Intro to Loops #${n}`, decisionNote: "Outside the 30-day refund window, sorry." };
    case "question-asked":
      return { kind, url: "/courses/intro-to-loops/lessons/1#question-42", askerName: "Grace Hopper", lessonTitle: "While loops", courseTitle: `Intro to Loops #${n}`, excerpt: "Why does my loop never terminate when the counter is a float? I tried everything in the lesson and it still spins forever." };
    case "question-answered":
      return { kind, url: "/courses/intro-to-loops/lessons/1#question-42", replierName: "Alan Turing", replierMark: "Instructor", lessonTitle: `While loops #${n}`, excerpt: "Floats accumulate rounding error, so compare with < rather than !=." };
    case "course-rated":
      return { kind, url: "/instructor/analytics?tab=course&course=1", studentName: "Linus T.", courseTitle: `Intro to Loops #${n}`, oldStars: n % 2 === 0 ? 3 : null, newStars: 5 };
    case "student-enrolled":
      return { kind, url: "/instructor/1/students", studentName: "Margaret Hamilton", courseTitle: `Intro to Loops #${n}` };
  }
}
