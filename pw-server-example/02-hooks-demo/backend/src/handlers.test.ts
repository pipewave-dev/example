import { test } from "node:test";
import assert from "node:assert/strict";
import { dispatchMessage, stripBearer } from "./handlers.ts";

const enc = new TextEncoder();
const dec = new TextDecoder();

test("ECHO replies with ECHO_RESPONSE echoing the exact bytes", () => {
  const r = dispatchMessage("ECHO", enc.encode("hi there"));
  assert.equal(r.kind, "reply");
  if (r.kind !== "reply") return;
  assert.equal(r.outputType, "ECHO_RESPONSE");
  assert.equal(dec.decode(r.data), "hi there");
  assert.equal(r.delaySec, undefined);
});

test("PING replies with PONG echoing the bytes", () => {
  const r = dispatchMessage("PING", enc.encode("2026"));
  assert.equal(r.kind, "reply");
  if (r.kind !== "reply") return;
  assert.equal(r.outputType, "PONG");
  assert.equal(dec.decode(r.data), "2026");
});

test("FIRE_AND_FORGET produces no reply", () => {
  assert.equal(dispatchMessage("FIRE_AND_FORGET", enc.encode("x")).kind, "noReply");
});

test("unknown type produces no reply", () => {
  assert.equal(dispatchMessage("WHATEVER", enc.encode("x")).kind, "noReply");
});

test("ERROR_TEST returns an error carrying the payload text", () => {
  const r = dispatchMessage("ERROR_TEST", enc.encode("boom"));
  assert.equal(r.kind, "error");
  if (r.kind !== "error") return;
  assert.equal(r.message, "intentional error from server: boom");
});

test("REQ_RES short message: delay <5s (ack path)", () => {
  const r = dispatchMessage("REQ_RES", enc.encode("hi"));
  assert.equal(r.kind, "reply");
  if (r.kind !== "reply") return;
  assert.equal(r.outputType, "REQ_RES");
  assert.equal(dec.decode(r.data), "Your request has been processed.");
  assert.equal(r.delaySec, 2); // min(len("hi"), 6) = 2
});

test("REQ_RES long message: delay capped at 6s (timeout path)", () => {
  const r = dispatchMessage("REQ_RES", enc.encode("hello world"));
  assert.equal(r.kind, "reply");
  if (r.kind !== "reply") return;
  assert.equal(r.delaySec, 6); // min(11, 6) = 6
});

test("stripBearer removes the Bearer prefix and surrounding whitespace", () => {
  assert.equal(stripBearer("Bearer alice"), "alice");
  assert.equal(stripBearer("  Bearer   bob "), "bob");
  assert.equal(stripBearer("carol"), "carol");
  assert.equal(stripBearer(""), "");
});
