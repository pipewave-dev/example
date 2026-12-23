import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMessage } from "./handlers.ts";

const hi = Buffer.from("h");

test("ECHO and PING reply with the same bytes", async () => {
  assert.deepEqual(await handleMessage("ECHO", hi), { reply: { type: "ECHO_RESPONSE", data: hi } });
  assert.deepEqual(await handleMessage("PING", hi), { reply: { type: "PONG", data: hi } });
});

test("FIRE_AND_FORGET sends no reply", async () => {
  assert.equal(await handleMessage("FIRE_AND_FORGET", hi), null);
});

test("ERROR_TEST and unknown types return an error", async () => {
  assert.deepEqual(await handleMessage("ERROR_TEST", hi), { error: "intentional error from server: h" });
  assert.deepEqual(await handleMessage("NOPE", hi), { error: "unsupported message type: NOPE" });
});

test("REQ_RES replies with the type of the request", async () => {
  const result = await handleMessage("REQ_RES", hi);
  assert.ok(result && "reply" in result);
  assert.equal(result.reply.type, "REQ_RES");
});
