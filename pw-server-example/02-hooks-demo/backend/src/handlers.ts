const encoder = new TextEncoder();
const decoder = new TextDecoder();

// C2S message types (client → server).
export const MSG_ECHO = "ECHO";
export const MSG_FIRE_AND_FORGET = "FIRE_AND_FORGET";
export const MSG_ERROR_TEST = "ERROR_TEST";
export const MSG_REQ_RES = "REQ_RES";
export const MSG_PING = "PING";

// S2C message types (server → client) used by handle_message replies.
export const MSG_ECHO_RESPONSE = "ECHO_RESPONSE";
export const MSG_PONG = "PONG";

/** Outcome of handling one client message. `delaySec` (REQ_RES only) tells the
 *  caller to sleep that many seconds before sending the reply frame. */
export type DispatchResult =
  | { kind: "reply"; outputType: string; data: Uint8Array; delaySec?: number }
  | { kind: "noReply" }
  | { kind: "error"; message: string };

/**
 * Pure port of the Go demo's HandleMessage switch. No I/O — server-push
 * (NEVER_STOP_CLOCK, SESSION_INFO_UPDATE) is handled elsewhere.
 */
export function dispatchMessage(inputType: string, inBytes: Uint8Array): DispatchResult {
  switch (inputType) {
    case MSG_ECHO:
      return { kind: "reply", outputType: MSG_ECHO_RESPONSE, data: inBytes };

    case MSG_PING:
      return { kind: "reply", outputType: MSG_PONG, data: inBytes };

    case MSG_FIRE_AND_FORGET:
      return { kind: "noReply" };

    case MSG_ERROR_TEST:
      return { kind: "error", message: `intentional error from server: ${decoder.decode(inBytes)}` };

    case MSG_REQ_RES: {
      // Short (<5 chars) messages ack within the client's 5s timeout; 5+ chars
      // sleep 5–6s and time out — matches the Go demo (min(len, 6)).
      const delaySec = Math.min(decoder.decode(inBytes).length, 6);
      return {
        kind: "reply",
        outputType: MSG_REQ_RES,
        data: encoder.encode("Your request has been processed."),
        delaySec,
      };
    }

    default:
      return { kind: "noReply" };
  }
}

/** Trim whitespace and a leading "Bearer " — mirrors the Go demo's trimToken. */
export function stripBearer(token: string): string {
  let t = token.trim();
  if (t.startsWith("Bearer ")) t = t.slice("Bearer ".length);
  return t.trim();
}
