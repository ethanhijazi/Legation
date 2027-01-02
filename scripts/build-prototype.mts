import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";

const env = process.env;
if (
  !["test", "development"].includes(env.LEGATION_APP_ENV ?? "") ||
  env.LEGATION_FIXTURE_MODE !== "true" ||
  (env.NEXT_PUBLIC_APP_ENV && env.NEXT_PUBLIC_APP_ENV !== env.LEGATION_APP_ENV) ||
  env.NODE_ENV === "production" ||
  env.VERCEL ||
  env.VERCEL_ENV ||
  [env.LEGATION_PUBLIC_POLLING_ENABLED, env.LEGATION_AUTO_PUBLISH_ENABLED].some(
    (v) => v !== undefined && v !== "false",
  )
)
  throw Error("Local development or test fixtures only");

const { walkthrough } = await import("./prototype-data.mts");
const { fixtureBundle } = await import("./fixture-browser.mts");
const tour = await walkthrough();
// Match Vite’s JSX transform to the production React runtime used by fixtureBundle.
// This standalone process has already rejected production and run the synthetic lifecycle.
Object.assign(process.env, { NODE_ENV: "production" });
const bundle = await fixtureBundle(
  'import {mount} from "/prototype/Demo.tsx";mount(' + JSON.stringify(tour) + ");",
);
const path = "/" + randomUUID();
const js =
  'if(window.top===window.self && ((location.protocol==="file:" && !location.host) || (location.protocol==="http:" && location.hostname==="127.0.0.1" && location.pathname==="' +
  path +
  '"))){' +
  bundle.replace(/<\/script/gi, "<\\/script") +
  "}";
const hash = createHash("sha256").update(js).digest("base64");
const css = [
  "src/app/globals.css",
  "src/reader/reader.css",
  "src/admin/review.css",
  "prototype/demo.css",
]
  .map((p) => readFileSync(p, "utf8").replace('@import "tailwindcss";', ""))
  .join("\n");
const license = readFileSync("node_modules/react/LICENSE", "utf8");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Legation · Private synthetic prototype</title><style>${css}</style></head>
<!-- React, React DOM and Scheduler
${license}
-->
<body><div id="app">Open the downloaded HTML file directly in a browser with JavaScript enabled. Hosted previews are disabled.</div><script>${js}</script></body></html>`;
mkdirSync(".prototype", { recursive: true, mode: 0o700 });
writeFileSync(".prototype/Legation.html", html, { mode: 0o600 });
console.log("Open .prototype/Legation.html locally");

if (process.argv.includes("--serve")) {
  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    const address = server.address();
    if (
      !address ||
      typeof address === "string" ||
      req.headers.host !== "127.0.0.1:" + address.port ||
      req.method !== "GET" ||
      req.url !== path
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(html);
  });
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    if (address && typeof address !== "string")
      console.log("http://127.0.0.1:" + address.port + path);
  });
}
