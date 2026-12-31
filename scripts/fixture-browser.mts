import { createRequire } from "node:module";
export async function fixtureBundle(entry: string): Promise<string> {
  const resolve = createRequire(import.meta.url).resolve;
  const { build } = await import(createRequire(resolve("vitest")).resolve("vite"));
  const bundle = await build({
    configFile: false,
    envFile: false,
    logLevel: "error",
    publicDir: false,
    plugins: [
      {
        name: "review-fixture",
        resolveId(id: string) {
          if (id.endsWith("fixture-entry")) return id;
        },
        load(id: string) {
          if (id.endsWith("fixture-entry")) return entry;
        },
      },
    ],
    build: {
      write: false,
      lib: { entry: "fixture-entry", formats: ["iife"], name: "ReviewTest" },
      minify: false,
    },
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
  });
  const output = (Array.isArray(bundle) ? bundle[0] : bundle).output;
  return output.find((o: { type: string }) => o.type === "chunk").code;
}
