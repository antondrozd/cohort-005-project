// ─── Refreshing the Knock feed token ───
// Browser-safe. KnockProvider asks for a new user token shortly before the
// current one expires. The session may have changed since the provider was
// mounted (logout or a DevUI switch in another tab), so a token is only
// handed back when /api/knock-token says it is for the same Knock user.
// Otherwise this returns null and the caller revalidates the layout, which
// drops the bell or remounts the feed as the right user.

/** What the browser needs to open a feed. Made by knock-auth.server.ts. */
export type KnockFeedConfig = {
  publicKey: string;
  feedChannelId: string;
  userToken: string;
};

/** What /api/knock-token returns: the Knock user id the token is for. */
export type KnockUserToken = { userId: string; token: string };

export const KNOCK_TOKEN_PATH = "/api/knock-token";

export async function refreshKnockToken(
  expectedUserId: string,
  fetchFn: typeof fetch = fetch
): Promise<string | null> {
  try {
    const response = await fetchFn(KNOCK_TOKEN_PATH, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const body: { userId?: unknown; token?: unknown } = await response.json();
    if (body.userId !== expectedUserId || typeof body.token !== "string") {
      return null;
    }
    return body.token;
  } catch {
    return null;
  }
}
