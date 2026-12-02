import { describe, expect, it } from "vitest";
import { describeNotification } from "./notification-copy";

describe("Refund Request Raised copy", () => {
  const raised = {
    kind: "refund-request-raised",
    url: "/admin/refunds?status=open",
    buyerName: "Ada Lovelace",
    courseTitle: "Intro to Loops",
    amount: "$79.00",
    isTeamLicence: false,
  } as const;

  it("names the buyer, amount and course in bold", () => {
    expect(describeNotification(raised)).toEqual({
      segments: [
        { text: "Ada Lovelace", bold: true },
        { text: " asked for a refund of ", bold: false },
        { text: "$79.00", bold: true },
        { text: " on ", bold: false },
        { text: "Intro to Loops", bold: true },
      ],
      excerpt: null,
    });
  });

  it("marks a Team Licence", () => {
    const message = describeNotification({ ...raised, isTeamLicence: true });

    expect(message.segments.at(-1)).toEqual({
      text: " (Team Licence)",
      bold: false,
    });
    expect(message.segments.map((s) => s.text).join("")).toBe(
      "Ada Lovelace asked for a refund of $79.00 on Intro to Loops (Team Licence)"
    );
  });
});

describe("Course Rated copy", () => {
  const rated = {
    kind: "course-rated",
    url: "/instructor/analytics?tab=course&course=7",
    studentName: "Ada Lovelace",
    courseTitle: "Intro to Loops",
    previousStars: null,
    stars: 4,
  } as const;

  it("names the Student, course and stars on a first rating", () => {
    expect(describeNotification(rated)).toEqual({
      segments: [
        { text: "Ada Lovelace", bold: true },
        { text: " rated ", bold: false },
        { text: "Intro to Loops", bold: true },
        { text: " 4★", bold: false },
      ],
      excerpt: null,
    });
  });

  it("gives the old and new stars on a changed rating", () => {
    expect(describeNotification({ ...rated, previousStars: 2 })).toEqual({
      segments: [
        { text: "Ada Lovelace", bold: true },
        { text: " changed their rating of ", bold: false },
        { text: "Intro to Loops", bold: true },
        { text: " from 2★ to 4★", bold: false },
      ],
      excerpt: null,
    });
  });
});

describe("Question Asked copy", () => {
  it("names the asker, lesson and course in bold, with the Question as the excerpt", () => {
    expect(
      describeNotification({
        kind: "question-asked",
        url: "/courses/intro-to-loops/lessons/4#question-12",
        askerName: "Ada Lovelace",
        lessonTitle: "While Loops",
        courseTitle: "Intro to Loops",
        excerpt: "Why does my loop never end?",
      })
    ).toEqual({
      segments: [
        { text: "Ada Lovelace", bold: true },
        { text: " asked a question on ", bold: false },
        { text: "While Loops", bold: true },
        { text: " in ", bold: false },
        { text: "Intro to Loops", bold: true },
      ],
      excerpt: "Why does my loop never end?",
    });
  });
});

describe("Question Answered copy", () => {
  const answered = {
    kind: "question-answered",
    url: "/courses/intro-to-loops/lessons/4#question-12",
    replierName: "Grace Hopper",
    replierRole: null,
    lessonTitle: "While Loops",
    excerpt: "Check your exit condition.",
  } as const;

  it("names the replier and lesson in bold, with the Reply as the excerpt", () => {
    expect(describeNotification(answered)).toEqual({
      segments: [
        { text: "Grace Hopper", bold: true },
        { text: " replied to your question on ", bold: false },
        { text: "While Loops", bold: true },
      ],
      excerpt: "Check your exit condition.",
    });
  });

  it("marks the course's Instructor", () => {
    const message = describeNotification({
      ...answered,
      replierRole: "instructor",
    });

    expect(message.segments[0]).toEqual({
      text: "Grace Hopper (Instructor)",
      bold: true,
    });
  });

  it("marks a Platform Admin", () => {
    const message = describeNotification({
      ...answered,
      replierRole: "platform_admin",
    });

    expect(message.segments[0]).toEqual({
      text: "Grace Hopper (Platform Admin)",
      bold: true,
    });
  });
});

describe("Refund Request Approved copy", () => {
  it("says the amount is on its way back, with course and amount in bold", () => {
    expect(
      describeNotification({
        kind: "refund-request-approved",
        url: "/settings",
        courseTitle: "Intro to Loops",
        amount: "$79.00",
        isTeamLicence: false,
      })
    ).toEqual({
      segments: [
        { text: "Your refund request for ", bold: false },
        { text: "Intro to Loops", bold: true },
        { text: " was approved: ", bold: false },
        { text: "$79.00", bold: true },
        { text: " is on its way back to you.", bold: false },
      ],
      excerpt: null,
    });
  });
});

describe("Refund Request Declined copy", () => {
  const declined = {
    kind: "refund-request-declined",
    url: "/team",
    courseTitle: "Intro to Loops",
    decisionNote: "Two Seats have been claimed.",
    isTeamLicence: true,
  } as const;

  it("says it was declined, with the decision note as the excerpt", () => {
    expect(describeNotification(declined)).toEqual({
      segments: [
        { text: "Your refund request for ", bold: false },
        { text: "Intro to Loops", bold: true },
        { text: " was declined.", bold: false },
      ],
      excerpt: "Two Seats have been claimed.",
    });
  });

  it("has no excerpt without a decision note", () => {
    expect(
      describeNotification({ ...declined, decisionNote: null }).excerpt
    ).toBeNull();
  });
});

describe("Student Enrolled copy", () => {
  it("names the Student and course in bold", () => {
    expect(
      describeNotification({
        kind: "student-enrolled",
        url: "/instructor/7/students",
        studentName: "Ada Lovelace",
        courseTitle: "Intro to Loops",
      })
    ).toEqual({
      segments: [
        { text: "Ada Lovelace", bold: true },
        { text: " enrolled in ", bold: false },
        { text: "Intro to Loops", bold: true },
      ],
      excerpt: null,
    });
  });
});
