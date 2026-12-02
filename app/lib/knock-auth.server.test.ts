import { generateKeyPairSync, createVerify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { knockFeedConfig, knockUserToken } from "./knock-auth.server";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
});
const signingKey = Buffer.from(
  privateKey.export({ type: "pkcs8", format: "pem" })
).toString("base64");

const env = {
  KNOCK_PUBLIC_API_KEY: "pk_test_123",
  KNOCK_FEED_CHANNEL_ID: "channel-abc",
  KNOCK_SIGNING_KEY: signingKey,
};

function decode(token: string) {
  const [header, payload, signature] = token.split(".");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${header}.${payload}`);
  return {
    header: JSON.parse(Buffer.from(header, "base64url").toString()),
    payload: JSON.parse(Buffer.from(payload, "base64url").toString()),
    signatureValid: verifier.verify(
      publicKey,
      Buffer.from(signature, "base64url")
    ),
  };
}

describe("knockFeedConfig", () => {
  it("is null when nobody is signed in", async () => {
    expect(await knockFeedConfig(null, env)).toBeNull();
  });

  it("gives a signed-in user the public key, channel id and a 1h RS256 token for them", async () => {
    const config = await knockFeedConfig(42, env);

    expect(config).toMatchObject({
      publicKey: "pk_test_123",
      feedChannelId: "channel-abc",
    });
    const { header, payload, signatureValid } = decode(config!.userToken);
    expect(header.alg).toBe("RS256");
    expect(signatureValid).toBe(true);
    expect(payload.sub).toBe("42");
    expect(payload.exp - payload.iat).toBe(3600);
  });

  it.each([
    "KNOCK_PUBLIC_API_KEY",
    "KNOCK_FEED_CHANNEL_ID",
    "KNOCK_SIGNING_KEY",
  ])("is null when %s is missing", async (name) => {
    expect(
      await knockFeedConfig(42, { ...env, [name]: undefined })
    ).toBeNull();
    expect(await knockFeedConfig(42, { ...env, [name]: "" })).toBeNull();
  });

  it("is null, rather than failing the page, when the signing key is malformed", async () => {
    const malformed = { ...env, KNOCK_SIGNING_KEY: "not-a-key" };

    expect(await knockFeedConfig(42, malformed)).toBeNull();
    expect(await knockUserToken(42, malformed)).toBeNull();
  });
});

describe("knockUserToken", () => {
  it("mints a fresh token for the session user, naming them", async () => {
    const result = await knockUserToken(7, env);

    expect(result?.userId).toBe("7");
    const { payload, signatureValid } = decode(result!.token);
    expect(signatureValid).toBe(true);
    expect(payload.sub).toBe("7");
  });

  it("is null when nobody is signed in", async () => {
    expect(await knockUserToken(null, env)).toBeNull();
  });
});
