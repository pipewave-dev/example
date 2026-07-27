import type { AdminClient } from "./admin.ts";

export const MSG_NEVER_STOP_CLOCK = "NEVER_STOP_CLOCK";

const encoder = new TextEncoder();

/**
 * Server-push port of the Go demo's sendNeverStopClock goroutine: every 2s,
 * push `unix-ts: <seconds>` to the user via the admin API. Returns the timer
 * handle so the caller could clearInterval it (the demo runs it forever).
 */
export function startClock(admin: AdminClient, userId: string): NodeJS.Timeout {
  return setInterval(() => {
    const seconds = Math.floor(Date.now() / 1000);
    void admin.sendToUser(userId, MSG_NEVER_STOP_CLOCK, encoder.encode(`unix-ts: ${seconds}`));
  }, 2000);
}
