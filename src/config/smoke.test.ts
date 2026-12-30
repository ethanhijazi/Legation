import { afterEach, describe, it, expect, vi } from "vitest";
import { smoke } from "../../scripts/smoke-dev.mjs";

const dev = { LEGATION_APP_ENV: "development", NEXT_PUBLIC_APP_ENV: "development" };
const settings = {
  ...dev,
  SUPABASE_DEV_PROJECT_REF: "abcdefghijklmnopqrst",
  NEXT_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test",
  SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test",
  GEMINI_API_KEY: "private-test-value",
  GEMINI_MODEL_ID: "gemini-test",
  VERCEL_PREVIEW_URL: "https://legation-test.vercel.app",
};

afterEach(() => vi.unstubAllGlobals());

describe("development service checks", () => {
  it.each([
    {},
    { ...settings, NODE_ENV: "production" },
    { ...settings, VERCEL_ENV: "production" },
    { ...settings, LEGATION_APP_ENV: "production" },
  ])("blocks unsafe environments before requests", async (env) => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await smoke(env))[0]).toContain("FAILED");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not send credentials to a substituted project", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const result = await smoke({
      ...settings,
      NEXT_PUBLIC_SUPABASE_URL: "https://attacker.invalid",
      GEMINI_API_KEY: "",
      VERCEL_PREVIEW_URL: "",
    });
    expect(result[0]).toContain("mismatch");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "checks private reads and cleans up when anonymous access is denied = %s",
    async (denied) => {
      let marker = "";
      let path = "";
      let deleted = false;
      const fetch = vi.fn(async (url: string, init: RequestInit) => {
        const headers = new Headers(init.headers);
        if (url.includes("/rest/v1/")) return Response.json([]);
        if (url.includes("/bucket/")) return Response.json({ public: false });
        if (init.method === "POST") {
          marker = String(init.body);
          path = url.split("/legation-raw/")[1]!;
          return Response.json({});
        }
        if (init.method === "DELETE") {
          deleted = JSON.parse(String(init.body)).prefixes[0] === path;
          return Response.json([{ name: path }]);
        }
        if (url.includes("/object/")) {
          if (headers.get("apikey") === settings.SUPABASE_SERVICE_ROLE_KEY || !denied)
            return new Response(marker);
          return new Response(null, { status: 403 });
        }
        if (url.includes("googleapis.com"))
          return Response.json({
            name: "models/gemini-test",
            supportedGenerationMethods: ["generateContent"],
          });
        return new Response("Legation NON-PRODUCTION ENVIRONMENT (DEVELOPMENT)");
      });
      vi.stubGlobal("fetch", fetch);
      const results = await smoke(settings);
      expect(results[0]).toContain(denied ? "Supabase OK" : "Supabase FAILED");
      expect(results.slice(1)).toEqual(["Gemini OK", "Vercel OK"]);
      expect(deleted).toBe(true);
      expect(path).toMatch(/^smoke\//);
      for (const [url, options] of fetch.mock.calls) {
        expect(options.redirect).toBe("error");
        if (url.includes("vercel.app")) expect(options.headers).toBeUndefined();
      }
    },
  );

  it("redacts transport errors and provider responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new Error(settings.SUPABASE_SERVICE_ROLE_KEY))
        .mockResolvedValue(new Response(settings.GEMINI_API_KEY, { status: 401 })),
    );
    const results = await smoke(settings);
    expect(results.every((r) => r.includes("FAILED"))).toBe(true);
    expect(results.join(" ")).not.toContain(settings.GEMINI_API_KEY);
    expect(results.join(" ")).not.toContain(settings.SUPABASE_SERVICE_ROLE_KEY);
  });
});
