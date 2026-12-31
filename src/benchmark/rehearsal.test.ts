import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { expect, test } from "vitest";

function run(...args: string[]) {
  return spawnSync(process.execPath, [resolve("scripts/rehearse-evaluation.mts"), ...args], {
    env: { NODE_ENV: "test" },
    encoding: "utf8",
    timeout: 10000,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

test("closed rehearsal runs internal controls and prints only deterministic synthetic aggregates", () => {
  const result = run();
  expect(result.status).toBe(0);
  expect(result.stderr).toBe("");
  expect(run().stdout).toBe(result.stdout);
  const report = JSON.parse(result.stdout);
  expect(report).toMatchObject({
    synthetic: true,
    authorized: false,
    gate: "unevaluated",
    citations: "untested",
  });
  expect(report.reports).toHaveLength(2);
  expect(report.reports[1]).toMatchObject({
    minutesCapability: "unsupported",
    missing: 1,
    extra: 1,
    unkeyed: 1,
  });
  expect(report.reports[1].checks).toContainEqual(
    expect.objectContaining({
      field: "outcome",
      numerator: 0,
      denominator: 3,
      unsupported: 2,
      missing: 1,
      referenceUnknown: 1,
    }),
  );
});
test.each(["--evaluation", "--approved", "outside-fixture.json", "granicus:view=1:clip=999"])(
  "rejects external argument %s without a report",
  (arg) => {
    const result = run(arg);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/Closed rehearsal/);
    expect(result.stderr).not.toContain(arg);
  },
);
