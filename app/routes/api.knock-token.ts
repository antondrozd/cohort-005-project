import { data } from "react-router";
import type { Route } from "./+types/api.knock-token";
import { getCurrentUserId } from "~/lib/session";
import { knockUserToken } from "~/lib/knock-auth.server";

// A fresh Knock feed token for the session user, asked for by KnockProvider's
// onUserTokenExpiring (see app/lib/knock-token.ts). A thrown 401 when signed
// out or when Knock isn't configured, so the client revalidates the layout
// instead.
export async function loader({ request }: Route.LoaderArgs) {
  const token = await knockUserToken(await getCurrentUserId(request));
  if (!token) throw data("Not signed in", { status: 401 });
  return Response.json(token, { headers: { "Cache-Control": "no-store" } });
}
