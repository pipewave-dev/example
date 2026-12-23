export type Result =
  | { reply: { type: string; data: Buffer } }
  | { error: string }
  | null; // no reply

const sleep = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** The possible outcomes of a client message: a reply, no reply, an error, a slow reply. */
export async function handleMessage(type: string, data: Buffer): Promise<Result> {
  switch (type) {
    case "ECHO":
      return { reply: { type: "ECHO_RESPONSE", data } };

    case "PING":
      return { reply: { type: "PONG", data } };

    case "FIRE_AND_FORGET":
      console.log("fire and forget:", data.toString());
      return null;

    case "ERROR_TEST":
      // Arrives in usePipewaveError, under the type of the request.
      return { error: `intentional error from server: ${data}` };

    case "REQ_RES":
      // One second per character, at most 6. The browser waits 5 seconds.
      // Replying with the type of the request is what makes sendWaitAck resolve.
      await sleep(Math.min(data.length, 6));
      return { reply: { type: "REQ_RES", data: Buffer.from("Your request has been processed.") } };

    default:
      return { error: `unsupported message type: ${type}` };
  }
}
