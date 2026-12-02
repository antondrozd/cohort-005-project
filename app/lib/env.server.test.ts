import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadEnv } from "./env.server";

const NAME = "CADENCE_ENV_TEST_VALUE";

afterEach(() => {
  delete process.env[NAME];
});

describe("loadEnv", () => {
  it("puts the values from a .env file into process.env", () => {
    const file = join(mkdtempSync(join(tmpdir(), "env-")), ".env");
    writeFileSync(file, `${NAME}=from-the-file\n`);

    loadEnv(file);

    expect(process.env[NAME]).toBe("from-the-file");
  });

  it("does nothing when there is no .env file", () => {
    const file = join(mkdtempSync(join(tmpdir(), "env-")), ".env");

    expect(() => loadEnv(file)).not.toThrow();
    expect(process.env[NAME]).toBeUndefined();
  });
});
