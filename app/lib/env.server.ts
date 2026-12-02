import { existsSync } from "node:fs";

// ─── Server environment ───
// Vite only exposes .env to client code through import.meta.env; it does not
// put it into process.env for server code. app/entry.server.tsx calls this at
// server startup so KNOCK_*, POSTMARK_* and friends reach the server. Values
// already in the environment win over the file. See .env.example.

export function loadEnv(path = ".env"): void {
  if (existsSync(path)) process.loadEnvFile(path);
}
