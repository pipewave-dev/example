import { createPublicKey, verify as cryptoVerify } from "node:crypto";

// Fixed SPKI DER prefix for an Ed25519 public key (RFC 8410). The raw 32-byte
// key is appended to form a 44-byte SPKI structure Node can import.
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/**
 * Verify an Ed25519 signature over the raw request body.
 * pubKeyB64 is the raw 32-byte key (base64) from GET /api/v1/webhook/public-key.
 * Returns false on any malformed input instead of throwing.
 */
export function verifySignature(pubKeyB64: string, body: Buffer, sigB64: string): boolean {
  try {
    const raw = Buffer.from(pubKeyB64, "base64");
    if (raw.length !== 32) return false;
    const spki = Buffer.concat([ED25519_SPKI_PREFIX, raw]);
    const keyObject = createPublicKey({ key: spki, format: "der", type: "spki" });
    const sig = Buffer.from(sigB64, "base64");
    return cryptoVerify(null, body, keyObject, sig);
  } catch {
    return false;
  }
}
