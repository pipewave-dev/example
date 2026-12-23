import { createPublicKey, verify } from "node:crypto";

// Node imports Ed25519 keys as SPKI. This is the fixed SPKI header (RFC 8410) that
// goes in front of the 32 raw key bytes.
const SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/** Checks the X-Pipewave-Signature header against the raw request body. */
export function verifySignature(publicKeyB64: string, body: Buffer, signatureB64: string): boolean {
  try {
    const key = createPublicKey({
      key: Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyB64, "base64")]),
      format: "der",
      type: "spki",
    });
    return verify(null, body, key, Buffer.from(signatureB64, "base64"));
  } catch {
    return false; // malformed key or signature
  }
}

/** Reads the public key from the admin API, waiting until pipewave-server is up. */
export async function fetchPublicKey(adminUrl: string, apiKey: string): Promise<string> {
  for (;;) {
    try {
      const res = await fetch(`${adminUrl}/api/v1/webhook/public-key`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { public_key_in_base64: string };
      return body.public_key_in_base64;
    } catch (error) {
      console.log(`waiting for pipewave-server at ${adminUrl}: ${error}`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
