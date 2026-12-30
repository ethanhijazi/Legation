import { describe, expect, it } from "vitest";
import { parseServerEnv } from "./env";
import { getSyntheticFixtureProposals, V01_JURISDICTION_SLUG } from "@/domain";

describe("parseServerEnv guardrails", () => {
  it("defaults safely for local development without requiring paid credentials", () => {
    const env = parseServerEnv({});

    expect(env.LEGATION_APP_ENV).toBe("development");
    expect(env.NEXT_PUBLIC_APP_ENV).toBe("development");
    expect(env.LEGATION_JURISDICTION).toBe(V01_JURISDICTION_SLUG);
    expect(env.LEGATION_FIXTURE_MODE).toBe(false);
    expect(env.LEGATION_AUTO_PUBLISH_ENABLED).toBe(false);
    expect(env.LEGATION_PUBLIC_POLLING_ENABLED).toBe(false);
    expect(env.GEMINI_TIER).toBe("free");
  });

  it("allows explicit fixture mode in development and test environments", () => {
    const devEnv = parseServerEnv({
      LEGATION_APP_ENV: "development",
      NEXT_PUBLIC_APP_ENV: "development",
      LEGATION_FIXTURE_MODE: "true",
    });
    expect(devEnv.LEGATION_FIXTURE_MODE).toBe(true);

    const testEnv = parseServerEnv({
      LEGATION_APP_ENV: "test",
      NEXT_PUBLIC_APP_ENV: "test",
      LEGATION_FIXTURE_MODE: "true",
    });
    expect(testEnv.LEGATION_FIXTURE_MODE).toBe(true);
  });

  it("rejects fixture mode in production", () => {
    expect(() =>
      parseServerEnv({
        LEGATION_APP_ENV: "production",
        NEXT_PUBLIC_APP_ENV: "production",
        LEGATION_FIXTURE_MODE: "true",
      }),
    ).toThrow(/LEGATION_FIXTURE_MODE must be false/);
  });

  it("rejects enabling public polling in v0.1 across all environments", () => {
    expect(() =>
      parseServerEnv({
        LEGATION_APP_ENV: "development",
        NEXT_PUBLIC_APP_ENV: "development",
        LEGATION_PUBLIC_POLLING_ENABLED: "true",
      }),
    ).toThrow();

    expect(() =>
      parseServerEnv({
        LEGATION_APP_ENV: "production",
        NEXT_PUBLIC_APP_ENV: "production",
        LEGATION_PUBLIC_POLLING_ENABLED: "true",
      }),
    ).toThrow();
  });

  it("rejects mismatched server and public environment labels", () => {
    expect(() =>
      parseServerEnv({
        LEGATION_APP_ENV: "development",
        NEXT_PUBLIC_APP_ENV: "production",
      }),
    ).toThrow(/NEXT_PUBLIC_APP_ENV must match LEGATION_APP_ENV/);
  });

  it("rejects jurisdictions outside v0.1 Comal County scope", () => {
    expect(() =>
      parseServerEnv({
        LEGATION_JURISDICTION: "texas-legislature",
      }),
    ).toThrow();
  });
});

describe("getSyntheticFixtureProposals safety boundary", () => {
  it("returns empty list when fixture mode is disabled", () => {
    expect(
      getSyntheticFixtureProposals({ appEnv: "development", fixtureMode: false }),
    ).toHaveLength(0);
  });

  it("returns explicitly marked synthetic fixtures only in non-production fixture mode", () => {
    const items = getSyntheticFixtureProposals({ appEnv: "development", fixtureMode: true });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.isSyntheticFixture)).toBe(true);
  });

  it("throws if called in production", () => {
    expect(() =>
      getSyntheticFixtureProposals({ appEnv: "production", fixtureMode: false }),
    ).toThrow(/prohibited in production/i);
  });
});

describe("public Supabase credentials", () => {
  it.each(["anon", "service_role"])("checks the role of a legacy %s key", (role) => {
    const payload = Buffer.from(JSON.stringify({ role })).toString("base64url");
    const parse = () => parseServerEnv({ NEXT_PUBLIC_SUPABASE_ANON_KEY: `test.${payload}.test` });
    if (role === "anon") expect(parse).not.toThrow();
    else expect(parse).toThrow(/publishable key/);
  });

  it("rejects private keys in the public slot", () => {
    expect(() => parseServerEnv({ NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_secret_test" })).toThrow();
  });
});
