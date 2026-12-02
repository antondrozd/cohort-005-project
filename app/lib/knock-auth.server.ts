import { signUserToken } from "@knocklabs/node";

// ─── Browser auth for the Knock feed ───
// Enhanced security is on in Knock, so the browser needs a signed user token
// to read a feed. Tokens are RS256, signed locally with KNOCK_SIGNING_KEY (no
// network call) and live for an hour. The app layout loader hands the first
// one to the browser; /api/knock-token hands out fresh ones before it
// expires. Without the public key, channel id or signing key there is no feed
// (and no bell), so Cadence still runs without a Knock account. See
// docs/adr/0013.

type Env = Record<string, string | undefined>;

export type KnockFeedConfig = {
  publicKey: string;
  feedChannelId: string;
  userToken: string;
};

/** What /api/knock-token returns: the Knock user id the token is for. */
export type KnockUserToken = { userId: string; token: string };

const TOKEN_LIFETIME_SECONDS = 60 * 60;

/** The Knock user id for a Cadence user. Matches notify.server.ts. */
function knockUserId(userId: number): string {
  return String(userId);
}

/** Signs a token, or logs and returns null when the signing key is bad. */
async function sign(userId: number, signingKey: string): Promise<string | null> {
  try {
    return await signUserToken(knockUserId(userId), {
      signingKey,
      expiresInSeconds: TOKEN_LIFETIME_SECONDS,
    });
  } catch (error) {
    console.error("Could not sign a Knock user token", error);
    return null;
  }
}

/**
 * What the browser needs to open the signed-in user's feed, or null when
 * signed out or when any Knock key is missing or unusable.
 */
export async function knockFeedConfig(
  userId: number | null,
  env: Env = process.env
): Promise<KnockFeedConfig | null> {
  const publicKey = env.KNOCK_PUBLIC_API_KEY;
  const feedChannelId = env.KNOCK_FEED_CHANNEL_ID;
  const signingKey = env.KNOCK_SIGNING_KEY;
  if (userId === null || !publicKey || !feedChannelId || !signingKey) {
    return null;
  }
  const userToken = await sign(userId, signingKey);
  return userToken ? { publicKey, feedChannelId, userToken } : null;
}

/**
 * A fresh token for the session user, or null when signed out or when the
 * signing key is missing or unusable.
 */
export async function knockUserToken(
  userId: number | null,
  env: Env = process.env
): Promise<KnockUserToken | null> {
  const signingKey = env.KNOCK_SIGNING_KEY;
  if (userId === null || !signingKey) return null;
  const token = await sign(userId, signingKey);
  return token ? { userId: knockUserId(userId), token } : null;
}
