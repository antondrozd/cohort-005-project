// PROTOTYPE (throwaway). Vite doesn't put .env into process.env, so load it here.
try {
  process.loadEnvFile();
} catch {}

export function getKnockClientConfig() {
  const publicKey = process.env.KNOCK_PUBLIC_API_KEY;
  const feedId = process.env.KNOCK_FEED_CHANNEL_ID;
  return publicKey && feedId ? { publicKey, feedId } : null;
}
