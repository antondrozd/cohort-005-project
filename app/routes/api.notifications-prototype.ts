// PROTOTYPE (throwaway). Triggers a v1 kind at the signed-in user (or another user id)
// against the real Knock Development environment, identifying the recipient inline.
import type { Route } from "./+types/api.notifications-prototype";
import { triggerPrototype } from "~/components/notifications-prototype/trigger.server";

export async function action({ request }: Route.ActionArgs) {
  return triggerPrototype(request);
}
