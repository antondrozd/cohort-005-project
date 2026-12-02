import { describe, expect, it } from "vitest";
import { buildNotification, refundRequestRaised } from "./notifications";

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
