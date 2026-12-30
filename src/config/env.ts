import { isAnonKey } from "./supabase-key.mts";
import { z } from "zod";
import { V01_JURISDICTION_SLUG, type AppEnvironment } from "@/domain/states";

const booleanFlagSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const optionalNonEmptyString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const optionalUrlString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined))
  .pipe(z.string().url().optional());

const publicEnvSchema = z.object({
  NEXT_PUBLIC_APP_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_SUPABASE_URL: optionalUrlString,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: optionalNonEmptyString.refine(
    (key) => !key || isAnonKey(key),
    "Use a Supabase publishable key or legacy anon key.",
  ),
});

const serverEnvSchema = publicEnvSchema
  .extend({
    LEGATION_APP_ENV: z.enum(["development", "test", "production"]).default("development"),
    LEGATION_JURISDICTION: z.literal(V01_JURISDICTION_SLUG).default(V01_JURISDICTION_SLUG),
    LEGATION_FIXTURE_MODE: booleanFlagSchema,
    LEGATION_AUTO_PUBLISH_ENABLED: booleanFlagSchema,
    LEGATION_PUBLIC_POLLING_ENABLED: z
      .enum(["false"])
      .default("false")
      .transform(() => false as const),
    SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptyString,
    TRIGGER_SECRET_KEY: optionalNonEmptyString,
    GEMINI_API_KEY: optionalNonEmptyString,
    GEMINI_MODEL_ID: z.string().trim().min(1).default("gemini-2.5-flash-lite"),
    GEMINI_TIER: z.enum(["free", "paid"]).default("free"),
  })
  .superRefine((env, ctx) => {
    if (env.LEGATION_APP_ENV === "production" && env.LEGATION_FIXTURE_MODE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["LEGATION_FIXTURE_MODE"],
        message: "LEGATION_FIXTURE_MODE must be false when LEGATION_APP_ENV is production.",
      });
    }

    if (env.LEGATION_APP_ENV !== env.NEXT_PUBLIC_APP_ENV) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["NEXT_PUBLIC_APP_ENV"],
        message:
          "NEXT_PUBLIC_APP_ENV must match LEGATION_APP_ENV to avoid hiding non-production banners.",
      });
    }
  });

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parsePublicEnv(raw: Record<string, string | undefined>): PublicEnv {
  return publicEnvSchema.parse({
    NEXT_PUBLIC_APP_ENV: raw.NEXT_PUBLIC_APP_ENV ?? raw.LEGATION_APP_ENV ?? "development",
    NEXT_PUBLIC_SITE_URL: raw.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
    NEXT_PUBLIC_SUPABASE_URL: raw.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: raw.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const appEnv: AppEnvironment =
    raw.LEGATION_APP_ENV === "production" ||
    raw.LEGATION_APP_ENV === "test" ||
    raw.LEGATION_APP_ENV === "development"
      ? raw.LEGATION_APP_ENV
      : raw.NODE_ENV === "test"
        ? "test"
        : "development";

  return serverEnvSchema.parse({
    NEXT_PUBLIC_APP_ENV: raw.NEXT_PUBLIC_APP_ENV ?? appEnv,
    NEXT_PUBLIC_SITE_URL: raw.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
    NEXT_PUBLIC_SUPABASE_URL: raw.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: raw.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    LEGATION_APP_ENV: raw.LEGATION_APP_ENV ?? appEnv,
    LEGATION_JURISDICTION: raw.LEGATION_JURISDICTION ?? V01_JURISDICTION_SLUG,
    LEGATION_FIXTURE_MODE: raw.LEGATION_FIXTURE_MODE ?? "false",
    LEGATION_AUTO_PUBLISH_ENABLED: raw.LEGATION_AUTO_PUBLISH_ENABLED ?? "false",
    LEGATION_PUBLIC_POLLING_ENABLED: raw.LEGATION_PUBLIC_POLLING_ENABLED ?? "false",
    SUPABASE_SERVICE_ROLE_KEY: raw.SUPABASE_SERVICE_ROLE_KEY,
    TRIGGER_SECRET_KEY: raw.TRIGGER_SECRET_KEY,
    GEMINI_API_KEY: raw.GEMINI_API_KEY,
    GEMINI_MODEL_ID: raw.GEMINI_MODEL_ID ?? "gemini-2.5-flash-lite",
    GEMINI_TIER: raw.GEMINI_TIER ?? "free",
  });
}

export function getServerEnv(): ServerEnv {
  return parseServerEnv(process.env);
}
