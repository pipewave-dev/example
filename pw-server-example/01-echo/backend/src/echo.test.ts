import { test } from "node:test";
import assert from "node:assert/strict";
import { echoReply, stripBearer } from "./echo.ts";

const dec = new TextDecoder();

test("echoReply wraps the message with a fixed timestamp", () => {
  const now = new Date("2026-07-27T09:05:03Z");
  const { outputType, data } = echoReply(new TextEncoder().encode("hello"), now);
  assert.equal(outputType, "ECHO_RES");
  // HH:MM:SS in local time — assert the structure, not the zone-shifted value.
  assert.match(dec.decode(data), /^Got \[hello\] at \d{2}:\d{2}:\d{2}$/);
});

test("echoReply preserves the exact message text incl. brackets", () => {
  const { data } = echoReply(new TextEncoder().encode("a [b] c"), new Date());
  assert.match(dec.decode(data), /^Got \[a \[b\] c\] at /);
});

test("stripBearer removes the Bearer prefix and surrounding whitespace", () => {
  assert.equal(stripBearer("Bearer alice"), "alice");
  assert.equal(stripBearer("  Bearer   bob "), "bob");
  assert.equal(stripBearer("carol"), "carol");
  assert.equal(stripBearer(""), "");
});
