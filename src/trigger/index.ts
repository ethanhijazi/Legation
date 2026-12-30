import { task } from "@trigger.dev/sdk";

// A no-op that verifies worker execution without touching records or external APIs.
export const legationSmoke = task({
  id: "legation-smoke",
  run: async () => ({ ok: true }),
});
