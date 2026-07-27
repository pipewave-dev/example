import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign, createPublicKey } from "node:crypto";
import { verifySignature } from "./verify.ts";

// Extract the raw 32-byte public key (base64) from a generated keypair, the
// same format pipewave's GET /api/v1/webhook/public-key returns.
function rawPubKeyB64(pub: ReturnType<typeof createPublicKey>): string {
  const spki = pub.export({ type: "spki", format: "der" });
  return Buffer.from(spki.subarray(spki.length - 32)).toString("base64");
}

test("verifySignature accepts a valid Ed25519 signature over the raw body", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const body = Buffer.from(JSON.stringify({ hello: "world" }));
  const sig = sign(null, body, privateKey).toString("base64");
  assert.equal(verifySignature(rawPubKeyB64(publicKey), body, sig), true);
});

test("verifySignature rejects a tampered body", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const body = Buffer.from("original");
  const sig = sign(null, body, privateKey).toString("base64");
  assert.equal(verifySignature(rawPubKeyB64(publicKey), Buffer.from("tampered"), sig), false);
});

test("verifySignature rejects garbage signature without throwing", () => {
  const { publicKey } = generateKeyPairSync("ed25519");
  assert.equal(verifySignature(rawPubKeyB64(publicKey), Buffer.from("x"), "!!notbase64!!"), false);
});
