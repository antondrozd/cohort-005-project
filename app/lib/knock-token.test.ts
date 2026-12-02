import { describe, expect, it } from "vitest";
import { refreshKnockToken } from "./knock-token";

function respondWith(status: number, body: unknown): typeof fetch {
  return async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
}

describe("refreshKnockToken", () => {
  it("returns the new token when it is for the same user", async () => {
    const fetchFn = respondWith(200, { userId: "7", token: "new-token" });

    expect(await refreshKnockToken("7", fetchFn)).toBe("new-token");
  });

  it("returns null when the session has signed out", async () => {
    const fetchFn = respondWith(401, { error: "Not signed in" });

    expect(await refreshKnockToken("7", fetchFn)).toBeNull();
  });

  it("never hands over a token for a different user", async () => {
    const fetchFn = respondWith(200, { userId: "8", token: "someone-else" });

    expect(await refreshKnockToken("7", fetchFn)).toBeNull();
  });

  it("returns null when the request fails", async () => {
    const fetchFn: typeof fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    expect(await refreshKnockToken("7", fetchFn)).toBeNull();
  });
});
