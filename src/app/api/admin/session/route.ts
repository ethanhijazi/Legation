import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/config/env";
import { reviewerCookie, isReviewer, signIn, endSession } from "@/admin/reviewer";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
export async function GET(request: NextRequest) {
  const authorized = await isReviewer(request.cookies.get(reviewerCookie)?.value);
  return NextResponse.json({ authorized }, { status: authorized ? 200 : 403, headers });
}

export async function POST(request: NextRequest) {
  const env = getServerEnv();
  const site = new URL(env.NEXT_PUBLIC_SITE_URL);
  if (
    request.headers.get("origin") !== site.origin ||
    (env.LEGATION_APP_ENV === "production" && site.protocol !== "https:") ||
    request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded"
  ) {
    return new NextResponse(null, { status: 403, headers });
  }
  const redirect = (path: string) =>
    NextResponse.redirect(new URL(path, site), { status: 303, headers });
  const options = { httpOnly: true, secure: true, sameSite: "strict" as const, path: "/" };
  try {
    const form = await request.formData();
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
  return redirect("/admin/login?failed=login");
}
