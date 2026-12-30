import { isAnonKey } from "../src/config/supabase-key.mts";
import { z } from "zod";

type Env = Record<string, string | undefined>;

const development = z.object({
  LEGATION_APP_ENV: z.literal("development"),
  NEXT_PUBLIC_APP_ENV: z.literal("development"),
  NODE_ENV: z.enum(["development", "test"]).optional(),
  VERCEL_ENV: z.enum(["development", "preview"]).optional(),
  LEGATION_PUBLIC_POLLING_ENABLED: z.literal("false").optional(),
  LEGATION_AUTO_PUBLISH_ENABLED: z.literal("false").optional(),
});

const required = z.string().trim().min(1);
const providers = {
  supabase: z.object({
    SUPABASE_DEV_PROJECT_REF: z.string().regex(/^[a-z0-9]{20}$/),
    NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().trim().refine(isAnonKey),
    SUPABASE_SERVICE_ROLE_KEY: required,
  }),
  gemini: z.object({
    GEMINI_API_KEY: required,
    GEMINI_MODEL_ID: z.string().regex(/^gemini-[a-zA-Z0-9.-]+$/),
  }),
  vercel: z.object({
    VERCEL_PREVIEW_URL: z.string().regex(/^https:\/\/[a-z0-9-]+\.vercel\.app\/?$/),
  }),
};

class CheckFailure extends Error {}
function requireCheck(ok: unknown, message: string): asserts ok {
  if (!ok) throw new CheckFailure(message);
}

// Never forward credentials across origins or print provider response bodies.
async function request(step: string, url: string, init: RequestInit = {}, denied = false) {
  let response: Response;
  try {
    response = await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(15000) });
  } catch {
    throw new CheckFailure(step + " request failed");
  }
  if (denied) {
    requireCheck(
      [400, 403, 404].includes(response.status),
      step + " expected denial, received HTTP " + response.status,
    );
  } else {
    requireCheck(response.ok, step + " HTTP " + response.status);
  }
  return response;
}

function headers(key: string): Record<string, string> {
  // Legacy JWT keys double as bearer tokens. New Supabase keys use apikey only.
  return key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: "Bearer " + key };
}

async function supabase(env: z.infer<typeof providers.supabase>) {
  const base = env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
  requireCheck(
    base === "https://" + env.SUPABASE_DEV_PROJECT_REF + ".supabase.co",
    "Development project mismatch",
  );
  const reader = headers(env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const server = headers(env.SUPABASE_SERVICE_ROLE_KEY);
  requireCheck(reader.apikey !== server.apikey, "Unsafe public key");
  const rows = await request(
    "Published view",
    base + "/rest/v1/published_proposals?select=id&limit=1",
    { headers: reader },
  );
  requireCheck(Array.isArray(await rows.json()), "Invalid published view response");

  const storage = base + "/storage/v1";
  const bucket = await request("Bucket metadata", storage + "/bucket/legation-raw", {
    headers: server,
  });
  requireCheck((await bucket.json()).public === false, "Raw bucket must be private");
  const path = "smoke/" + crypto.randomUUID() + ".txt";
  const object = storage + "/object/legation-raw/" + path;
  const marker = "SYNTHETIC Legation smoke check " + crypto.randomUUID();
  await request("Marker upload", object, {
    method: "POST",
    headers: { ...server, "Content-Type": "text/plain", "x-upsert": "false" },
    body: marker,
  });
  try {
    const result = await request("Private read", object, { headers: server });
    requireCheck((await result.text()) === marker, "Marker mismatch");
    await request("Anonymous read", object, { headers: reader }, true);
    await request("Public URL", storage + "/object/public/legation-raw/" + path, {}, true);
  } finally {
    const deleted = await request("Marker cleanup " + path, storage + "/object/legation-raw", {
      method: "DELETE",
      headers: { ...server, "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: [path] }),
    });
    const objects = await deleted.json();
    requireCheck(
      Array.isArray(objects) && objects.some((item) => item.name === path),
      "Check marker cleanup " + path,
    );
  }
}

async function gemini(env: z.infer<typeof providers.gemini>) {
  const model = "models/" + env.GEMINI_MODEL_ID;
  const result = await request(
    "Model metadata",
    "https://generativelanguage.googleapis.com/v1beta/" + model,
    { headers: { "x-goog-api-key": env.GEMINI_API_KEY } },
  );
  const data = await result.json();
  requireCheck(
    data.name === model && data.supportedGenerationMethods?.includes("generateContent"),
    "Configured model unavailable",
  );
}

async function vercel(env: z.infer<typeof providers.vercel>) {
  const page = await request("Preview", env.VERCEL_PREVIEW_URL);
  const html = await page.text();
  requireCheck(
    html.includes("Legation") &&
      html.includes("NON-PRODUCTION ENVIRONMENT") &&
      html.includes("DEVELOPMENT"),
    "Expected Legation development banner",
  );
}

async function check<T>(
  name: string,
  schema: z.ZodType<T>,
  test: (config: T) => Promise<void>,
  env: Env,
) {
  const parsed = schema.safeParse(env);
  if (!parsed.success)
    return (
      name +
      " FAILED missing or invalid " +
      parsed.error.issues.map((i) => i.path.join(".")).join(", ")
    );
  try {
    await test(parsed.data);
    return name + " OK";
  } catch (error) {
    return (
      name + " FAILED " + (error instanceof CheckFailure ? error.message : "unexpected response")
    );
  }
}

export async function smoke(env: Env) {
  if (!development.safeParse(env).success)
    return [
      "FAILED requires explicit development settings and disabled polling and auto-publication",
    ];
  return [
    await check("Supabase", providers.supabase, supabase, env),
    await check("Gemini", providers.gemini, gemini, env),
    await check("Vercel", providers.vercel, vercel, env),
  ];
}

if (import.meta.main) {
  const results = await smoke(process.env);
  console.log(results.join("\n"));
  if (results.some((line) => line.includes("FAILED"))) process.exitCode = 1;
}
