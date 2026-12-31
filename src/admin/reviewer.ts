import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getServerEnv } from "@/config/env";

export const reviewerCookie = "__Host-legation-reviewer";

const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(1024),
  code: z.string().regex(/^\d{6}$/),
});

function client(token?: string) {
  const env = getServerEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !/^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(url))
    throw Error("Reviewer service unavailable");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: token ? { Authorization: "Bearer " + token } : {},
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        }),
    },
  });
}

// All sensitive operations must repeat this check. Never rely on a layout or a client role.
function plausibleToken(token?: string): token is string {
  return !!token && token.length <= 3800 && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token);
}
export async function isReviewer(token?: string) {
  if (!plausibleToken(token)) return false;
  try {
    const db = client(token);
    const { data, error } = await db.auth.getUser(token);
    if (error || !data.user || data.user.is_anonymous) return false;
    const access = await db.rpc("legation_reviewer_access");
    return !access.error && access.data === true;
  } catch {
    return false;
  }
}

export async function endSession(token: string) {
  if (!plausibleToken(token)) return false;
  try {
    const { error } = await client().auth.admin.signOut(token, "local");
    return !error;
  } catch {
    return false;
  }
}

export async function signIn(form: FormData) {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return null;
  const { email, password, code } = parsed.data;
  const { auth } = client();
  const login = await auth.signInWithPassword({ email, password });
  if (login.error || !login.data.session) return null;
  let accepted = false;
  try {
    const factor = login.data.user.factors?.find(
      (f) => f.factor_type === "totp" && f.status === "verified",
    );
    if (!factor) return null;
    const verified = await auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (verified.error || !verified.data) return null;
    const token = verified.data.access_token;
    if (!(await isReviewer(token))) return null;
    accepted = true;
    return token;
  } finally {
    if (!accepted) await auth.signOut({ scope: "local" });
  }
}
