import { test } from "node:test";
import assert from "node:assert/strict";
import { echoReply } from "./echo.ts";

test("echoReply wraps the message with the local time", () => {
  const now = new Date(2026, 0, 1, 9, 5, 3);
  assert.equal(echoReply("a [b] c", now), "Got [a [b] c] at 09:05:03");
});
