import { describe, expect, it } from "vitest";
import { RouterContextProvider } from "react-router";
import { loader } from "./api.knock-token";

describe("GET /api/knock-token", () => {
  it("fails with a thrown 401 when signed out", async () => {
    const url = new URL("http://localhost/api/knock-token");
    const request = new Request(url);

    await expect(
      loader({
        request,
        url,
        pattern: "/api/knock-token",
        params: {},
        context: new RouterContextProvider(),
      })
    ).rejects.toMatchObject({ init: { status: 401 } });
  });
});
