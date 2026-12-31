import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/admin/session/route";
import { reviewerCookie } from "./reviewer";

const site = "https://legation.example";
const endpoint = site + "/api/admin/session";
const token = "synthetic.reviewer.session";
const calls: string[] = [];
let authorized = false;
let unavailable = "";
let mfa = true;
const user = {
  id: "synthetic",
  is_anonymous: false,
  user_metadata: { admin: true },
  factors: [{ id: "factor", factor_type: "totp", status: "verified" }],
};
function request(method: string, origin = site, session?: string) {
  const headers = new Headers({ origin });
  if (session) headers.set("cookie", reviewerCookie + "=" + session);
  const form = new URLSearchParams(
    session
      ? { action: "logout" }
      : {
          email: "test@example.com",
          password: "synthetic-only",
          code: "123456",
          action: "login",
        },
  );
  return new NextRequest(endpoint, { method, headers, body: method === "POST" ? form : undefined });
}
beforeEach(() => {
  authorized = false;
  unavailable = "";
  mfa = true;
  calls.length = 0;
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", site);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://aaaaaaaaaaaaaaaaaaaa.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_fixture");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      calls.push(path);
      if (unavailable && path.endsWith(unavailable))
        return Response.json({ message: "unavailable" }, { status: 403 });
      if (path.endsWith("/user")) return Response.json(user);
      if (path.endsWith("/legation_reviewer_access")) {
        if (new Headers(init?.headers).get("authorization") !== "Bearer " + token)
          throw Error("Wrong session");
        return Response.json(authorized);
      }
      if (path.endsWith("/challenge")) return Response.json({ id: "challenge" });
      if (path.endsWith("/token") || path.endsWith("/verify"))
        return Response.json({
          user: mfa ? user : { ...user, factors: [] },
          access_token: path.endsWith("/verify") ? token : "synthetic.first.factor",
          refresh_token: "fixture",
          expires_in: 3600,
          token_type: "bearer",
        });
      if (path.endsWith("/logout")) return new Response(null, { status: 204 });
      throw Error("Unexpected call");
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("anonymous or malformed sessions never reach Supabase", async () => {
  expect((await GET(request("GET"))).status).toBe(403);
  expect((await GET(request("GET", site, "bad"))).status).toBe(403);
  expect(calls).toEqual([]);
});
test("user-controlled metadata cannot grant access and role is rechecked", async () => {
  const req = request("GET", site, token);
  expect((await GET(req)).status).toBe(403);
  authorized = true;
  const response = await GET(req);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  authorized = false;
  expect((await GET(req)).status).toBe(403);
});
test("reject cross-origin login and logout before contacting auth", async () => {
  for (const session of [undefined, token])
    expect((await POST(request("POST", "https://other.example", session))).status).toBe(403);
  expect(calls).toEqual([]);
});
test("denied account gets no cookie and its new session ends", async () => {
  const result = await POST(request("POST"));
  expect(result.cookies.has(reviewerCookie)).toBe(false);
  expect(calls.at(-1)).toBe("/auth/v1/logout");
});
test("verified reviewer receives only an HTTP-only access cookie and can log out", async () => {
  authorized = true;
  const result = await POST(request("POST"));
  expect(calls).toContain("/auth/v1/factors/factor/verify");
  expect(result.cookies.get(reviewerCookie)).toMatchObject({
    value: token,
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    maxAge: 900,
  });
  expect(result.headers.get("location")).toBe(site + "/admin");
  const logout = await POST(request("POST", site, token));
  expect(logout.cookies.get(reviewerCookie)?.maxAge).toBe(0);
  expect(calls.at(-1)).toBe("/auth/v1/logout");
});

function post(body: string, extra: Record<string, string> = {}) {
  return POST(
    new NextRequest(endpoint, {
      method: "POST",
      headers: { origin: site, "content-type": "application/x-www-form-urlencoded", ...extra },
      body,
    }),
  );
}
test("bounds form bytes even when the size header is absent", async () => {
  expect((await post("email=" + "a".repeat(16384))).status).toBe(413);
  expect((await post("action=login", { "content-length": "50000" })).status).toBe(413);
  expect(calls).toEqual([]);
});
test("unknown, repeated and mixed fields fail before provider I/O", async () => {
  for (const body of [
    "action=logout&action=login",
    "action=logout&email=a",
    "email=x&email=y",
    "role=reviewer",
    "action=invalid",
  ])
    expect((await post(body)).status).toBe(400);
  expect((await post("action=logout", { "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect((await post("action=login", { origin: "null" })).status).toBe(403);
  expect(calls).toEqual([]);
});
test("malformed logout cookie is cleared without forwarding it", async () => {
  const response = await POST(request("POST", site, "malformed"));
  expect(response.cookies.get(reviewerCookie)?.maxAge).toBe(0);
  expect(calls).toEqual([]);
});
test("unavailable access checks and missing MFA fail closed", async () => {
  authorized = true;
  for (const step of ["/user", "/legation_reviewer_access"]) {
    unavailable = step;
    expect((await GET(request("GET", site, token))).status).toBe(403);
  }
  unavailable = "";
  mfa = false;
  calls.length = 0;
  const response = await POST(request("POST"));
  expect(response.cookies.has(reviewerCookie)).toBe(false);
  expect(calls.at(-1)).toBe("/auth/v1/logout");
  expect(calls.some((path) => path.endsWith("/verify"))).toBe(false);
});
test("failed account switch clears a pre-existing browser session", async () => {
  const response = await post("action=login", { cookie: reviewerCookie + "=" + token });
  expect(response.cookies.get(reviewerCookie)?.maxAge).toBe(0);
  expect(response.headers.get("location")).toBe(site + "/admin/login?failed=login");
});

test("same-origin rejected forms clear the prior session but foreign requests cannot sign it out", async () => {
  const cookie = reviewerCookie + "=" + token;
  for (const [body, status] of [
    ["action=login&email=x&email=y", 400],
    ["action=login&password=" + "x".repeat(16384), 413],
  ] as const) {
    const denied = await post(body, { cookie });
    expect(denied.status).toBe(status);
    expect(denied.cookies.get(reviewerCookie)?.maxAge).toBe(0);
  }
  const foreign = await post("action=login", { cookie, origin: "https://other.example" });
  expect(foreign.status).toBe(403);
  expect(foreign.cookies.has(reviewerCookie)).toBe(false);
  expect(calls).toEqual([]);
});
