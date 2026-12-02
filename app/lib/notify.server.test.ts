import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refundRequestRaised, type Notification } from "./notifications";
import {
  notify,
  outboxTransport,
  type NotificationTransport,
  type Trigger,
} from "./notify.server";

function raisedFor(...recipients: { id: number; name: string }[]): Notification {
  return {
    kind: "refund-request-raised",
    recipients,
    actorId: 9,
    data: refundRequestRaised({
      buyerName: "Ada Lovelace",
      courseTitle: "Intro to Loops",
      amountPaid: 7900,
      isTeamLicence: false,
    }),
  };
}

const pat = { id: 1, name: "Pat Admin" };
const sam = { id: 2, name: "Sam Admin" };

function recordingTransport() {
  const sent: Trigger[] = [];
  const transport: NotificationTransport = {
    async send(trigger) {
      sent.push(trigger);
    },
  };
  return { sent, transport };
}

describe("notify", () => {
  let errorLog: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    errorLog.mockRestore();
    vi.useRealTimers();
  });

  it("hands each Notification to the transport with Knock user ids", async () => {
    const { sent, transport } = recordingTransport();
    const notification = raisedFor(pat, sam);

    await notify([notification], transport);

    expect(sent).toEqual([
      {
        kind: "refund-request-raised",
        recipients: [
          { id: "1", name: "Pat Admin" },
          { id: "2", name: "Sam Admin" },
        ],
        data: notification.data,
      },
    ]);
  });

  it("logs a transport that throws and sends the rest", async () => {
    const { sent, transport: working } = recordingTransport();
    let calls = 0;
    const failsFirst: NotificationTransport = {
      async send(trigger) {
        calls += 1;
        if (calls === 1) throw new Error("Knock is down");
        await working.send(trigger);
      },
    };

    await expect(
      notify([raisedFor(pat), raisedFor(sam)], failsFirst)
    ).resolves.toBeUndefined();

    expect(sent.map((trigger) => trigger.recipients)).toEqual([
      [{ id: "2", name: "Sam Admin" }],
    ]);
    expect(errorLog).toHaveBeenCalledOnce();
  });

  it("gives up on a transport that never answers and sends the rest", async () => {
    vi.useFakeTimers();
    const { sent, transport: working } = recordingTransport();
    let calls = 0;
    const hangsFirst: NotificationTransport = {
      send(trigger) {
        calls += 1;
        if (calls === 1) return new Promise(() => {});
        return working.send(trigger);
      },
    };

    const done = notify([raisedFor(pat), raisedFor(sam)], hangsFirst);
    await vi.advanceTimersByTimeAsync(3000);
    await done;

    expect(sent.map((trigger) => trigger.recipients)).toEqual([
      [{ id: "2", name: "Sam Admin" }],
    ]);
    expect(errorLog).toHaveBeenCalledOnce();
  });
});

describe("outboxTransport", () => {
  it("writes the trigger as JSON", async () => {
    const directory = mkdtempSync(join(tmpdir(), "notifications-"));
    const notification = raisedFor(pat, sam);

    await notify([notification], outboxTransport(directory));

    const files = readdirSync(directory);
    expect(files).toHaveLength(1);
    const written = JSON.parse(readFileSync(join(directory, files[0]), "utf8"));
    expect(written).toEqual({
      kind: "refund-request-raised",
      recipients: [
        { id: "1", name: "Pat Admin" },
        { id: "2", name: "Sam Admin" },
      ],
      data: {
        kind: "refund-request-raised",
        url: "/admin/refunds?status=open",
        buyerName: "Ada Lovelace",
        courseTitle: "Intro to Loops",
        amount: "$79.00",
        isTeamLicence: false,
      },
    });
  });
});
