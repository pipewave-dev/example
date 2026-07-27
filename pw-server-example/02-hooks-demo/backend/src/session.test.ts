import { test } from "node:test";
import assert from "node:assert/strict";
import { formatSessionLines } from "./session.ts";

test("formats one session as 6 pipe-delimited columns with userId first", () => {
  const out = formatSessionLines("default", [
    {
      instance_id: "i1",
      holder_id: "h1",
      connection_type: "websocket",
      status: "active",
      connected_at: "2026-07-27T09:00:00Z",
    },
  ]);
  assert.equal(
    out,
    "default | i1 | h1 | websocket | active | 2026-07-27T09:00:00Z",
  );
});

test("joins multiple sessions with newlines", () => {
  const out = formatSessionLines("default", [
    { instance_id: "i1", holder_id: "h1", connection_type: "websocket", status: "active", connected_at: "t1" },
    { instance_id: "i2", holder_id: "h2", connection_type: "longpolling", status: "active", connected_at: "t2" },
  ]);
  assert.equal(out.split("\n").length, 2);
  assert.match(out, /^default \| i1 /);
  assert.match(out.split("\n")[1], /^default \| i2 /);
});

test("skips sessions with an empty instance_id", () => {
  const out = formatSessionLines("default", [
    { instance_id: "", holder_id: "h0", connection_type: "websocket", status: "gone", connected_at: "t0" },
    { instance_id: "i1", holder_id: "h1", connection_type: "websocket", status: "active", connected_at: "t1" },
  ]);
  assert.equal(out, "default | i1 | h1 | websocket | active | t1");
});

test("returns empty string when there are no sessions", () => {
  assert.equal(formatSessionLines("default", []), "");
});
