import { describe, expect, it } from "vitest";
import {
  buildNotification,
  parseNotificationData,
  questionAnswered,
  refundRequestRaised,
} from "./notifications";

const data = refundRequestRaised({
  buyerName: "Ada Lovelace",
  courseTitle: "Intro to Loops",
  amountPaid: 7900,
  isTeamLicence: false,
});

const pat = { id: 1, name: "Pat Admin" };
const sam = { id: 2, name: "Sam Admin" };

describe("buildNotification", () => {
  it("sends to every recipient when the actor is none of them", () => {
    expect(buildNotification(data, [pat, sam], 9)).toEqual([
      {
        kind: "refund-request-raised",
        recipients: [pat, sam],
        actorId: 9,
        data,
      },
    ]);
  });

  it("never notifies the actor", () => {
    const [notification] = buildNotification(data, [pat, sam], pat.id);

    expect(notification.recipients).toEqual([sam]);
  });

  it("builds nothing when the actor was the only recipient", () => {
    expect(buildNotification(data, [pat], pat.id)).toEqual([]);
  });
});

describe("parseNotificationData", () => {
  it("reads back a feed item's data as the Notification sent it", () => {
    const answered = questionAnswered({
      replierName: "Ira Instructor",
      replierRole: null,
      lessonTitle: "For loops",
      courseSlug: "intro-to-loops",
      lessonId: 3,
      questionId: 12,
      replyBody: "Use a range.",
    });

    expect(parseNotificationData(data)).toEqual(data);
    expect(parseNotificationData(answered)).toEqual(answered);
  });

  it("gives null for a kind this build doesn't know", () => {
    expect(
      parseNotificationData({ kind: "course-archived", url: "/courses" })
    ).toBeNull();
  });

  it("gives null when a known kind is missing a field", () => {
    expect(
      parseNotificationData({
        kind: "student-enrolled",
        url: "/instructor/1/students",
        courseTitle: "Intro to Loops",
      })
    ).toBeNull();
  });

  it("gives null for an item with no data", () => {
    expect(parseNotificationData(null)).toBeNull();
    expect(parseNotificationData(undefined)).toBeNull();
  });
});
