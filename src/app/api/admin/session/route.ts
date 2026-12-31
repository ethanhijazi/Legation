import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/config/env";
import { reviewerCookie, isReviewer, signIn, endSession } from "@/admin/reviewer";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
export async function GET(request: NextRequest) {
  const authorized = await isReviewer(request.cookies.get(reviewerCookie)?.value);
  return NextResponse.json({ authorized }, { status: authorized ? 200 : 403, headers });
}

// Bound the actual stream as well as the declared size. Reject duplicates instead
// of letting FormData.get and Object.fromEntries choose different values.
async function credentialsForm(request: NextRequest) {
  const limit = 16 * 1024;
  if (Number(request.headers.get("content-length")) > limit) return 413;
  const reader = request.body?.getReader();
  if (!reader) return 400;
  const bytes = new Uint8Array(limit);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > limit) {
        void reader.cancel().catch(() => {});
        return 413;
      }
      bytes.set(value, length);
      length += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  const data = new URLSearchParams(
    new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length)),
  );
  const form = new FormData();
  for (const [key, value] of data) {
    if (!["email", "password", "code", "action"].includes(key) || form.has(key)) return 400;
    form.set(key, value);
  }
  const action = form.get("action");
  if (action !== null && action !== "login" && action !== "logout") return 400;
  if (action === "logout" && data.size !== 1) return 400;
  return form;
}

export async function POST(request: NextRequest) {
  const env = getServerEnv();
  const site = new URL(env.NEXT_PUBLIC_SITE_URL);
  if (
    !["https:", "http:"].includes(site.protocol) ||
    site.username ||
    site.password ||
    request.headers.get("origin") !== site.origin ||
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (env.LEGATION_APP_ENV === "production" && site.protocol !== "https:") ||
    request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded"
  ) {
    return new NextResponse(null, { status: 403, headers });
  }
  const redirect = (path: string) =>
    NextResponse.redirect(new URL(path, site), { status: 303, headers });
  const options = { httpOnly: true, secure: true, sameSite: "strict" as const, path: "/" };
  // Run only after checking the trusted origin. A rejected account switch
  // must not leave the previous reviewer's cookie active in this browser.
  function clearPrior(response: NextResponse) {
    if (request.cookies.has(reviewerCookie))
      response.cookies.set(reviewerCookie, "", { ...options, maxAge: 0 });
    return response;
  }
  try {
    const form = await credentialsForm(request);
    if (typeof form === "number")
      return clearPrior(new NextResponse(null, { status: form, headers }));
    if (form.get("action") === "logout") {
      const token = request.cookies.get(reviewerCookie)?.value;
      const ended = !token || (await endSession(token));
      const response = redirect(ended ? "/admin/login" : "/admin/login?failed=logout");
      response.cookies.set(reviewerCookie, "", { ...options, maxAge: 0 });
      return response;
    }
    const token = await signIn(form);
    if (token) {
      const response = redirect("/admin");
      response.cookies.set(reviewerCookie, token, { ...options, maxAge: 900 });
      return response;
    }
  } catch {
    /* Uniform failure regardless of account or service state. */
  }
  return clearPrior(redirect("/admin/login?failed=login"));
}
