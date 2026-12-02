// PROTOTYPE (throwaway). Server-only trigger logic, kept out of the route module so the
// client never imports @knocklabs/node or the DB.
import "./env.server";
import { Knock } from "@knocklabs/node";
import { data } from "react-router";
import { db } from "~/db";
import { users } from "~/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUserId } from "~/lib/session";
import { sampleData, type NotificationKind } from "./kinds";

let counter = 0;

export async function triggerPrototype(request: Request) {
  const form = await request.formData();
  const kind = form.get("kind") as NotificationKind;
  const delayMs = Number(form.get("delayMs") ?? 0);
  const recipientId = Number(form.get("recipientId")) || (await getCurrentUserId(request));
  if (!recipientId) throw data("Select a user from the DevUI panel", { status: 401 });
  const recipient = db.select().from(users).where(eq(users.id, recipientId)).get();
  if (!recipient) throw data("No such user", { status: 404 });

  const knock = new Knock({ apiKey: process.env.KNOCK_SECRET_API_KEY, timeout: 3000, maxRetries: 0 });
  const payload = sampleData(kind, ++counter);

  const send = async () => {
    const started = Date.now();
    try {
      const res = await knock.workflows.trigger(kind, {
        recipients: [{ id: String(recipient.id), name: recipient.name }],
        data: payload,
      });
      console.log(`[knock-proto] ${kind} → user ${recipient.id} in ${Date.now() - started}ms`, res.workflow_run_id);
      return res.workflow_run_id;
    } catch (err) {
      console.error(`[knock-proto] ${kind} failed after ${Date.now() - started}ms`, err);
      return null;
    }
  };

  if (delayMs > 0) {
    setTimeout(send, delayMs);
    return { ok: true, scheduled: delayMs, kind, recipientId };
  }
  const runId = await send();
  return { ok: runId !== null, runId, kind, recipientId };
}
