import express from "express";
import type { Request, Response } from "express";
import { dispatchMessage, stripBearer } from "./handlers.ts";
import { verifySignature } from "./verify.ts";
import { AdminClient } from "./admin.ts";
import { formatSessionLines } from "./session.ts";
import { startClock } from "./broadcaster.ts";

const PORT = Number(process.env.PORT ?? 9000);
const ADMIN_URL = process.env.PIPEWAVE_ADMIN_URL ?? "http://localhost:8083";
const API_KEY = process.env.PIPEWAVE_API_KEY ?? "hooks-demo-key"; // same with SERVER.API_KEYS value in server-config.yaml
const MAX_SKEW_MS = 5 * 60 * 1000;

// Every connection authenticates as user "default" (token-as-username), so all
// server-push targets this single user — same as the Go demo's defaultUserID.
const DEFAULT_USER_ID = "default";
const MSG_SESSION_INFO_UPDATE = "SESSION_INFO_UPDATE";

const admin = new AdminClient(ADMIN_URL, API_KEY);

interface Meta {
  sent_at: number;
  id: string;
  event_type: string;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Push the current session list to the user. Delayed slightly so the new/closed
// session is reflected in the service before we query it (matches the Go demo's
// 500ms AfterFunc). Fire-and-forget: never blocks the webhook ack.
function scheduleSessionInfoUpdate(userId: string): void {
  if (!userId) return;
  setTimeout(() => {
    void (async () => {
      const sessions = await admin.getUserSessions(userId);
      await admin.sendToUser(userId, MSG_SESSION_INFO_UPDATE, new TextEncoder().encode(formatSessionLines(userId, sessions)));
    })();
  }, 500);
}

// Fetch the webhook public key once from the admin API. PIPEWAVE_PUBLIC_KEY
// overrides; empty string disables verification (dev only).
let publicKeyB64: string | null = null;
async function loadPublicKey(): Promise<void> {
  if (process.env.PIPEWAVE_PUBLIC_KEY !== undefined) {
    publicKeyB64 = process.env.PIPEWAVE_PUBLIC_KEY || null;
    return;
  }
  try {
    const res = await fetch(`${ADMIN_URL}/api/v1/webhook/public-key`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const body = (await res.json()) as { public_key_in_base64: string };
    publicKeyB64 = body.public_key_in_base64;
    console.log("loaded webhook public key from admin API");
  } catch (err) {
    console.warn(`could not load public key (${String(err)}); signature verification DISABLED (dev only)`);
    publicKeyB64 = null;
  }
}

const app = express();

app.post(
  "/pipewave/callback",
  express.raw({ type: "*/*", limit: "1mb" }),
  async (req: Request, res: Response) => {
    const body = req.body as Buffer;

    // 1. Verify signature (skipped only when no key is configured — dev).
    if (publicKeyB64) {
      const sig = req.header("X-Pipewave-Signature") ?? "";
      if (!verifySignature(publicKeyB64, body, sig)) {
        return res.status(401).json({ error: "bad signature" });
      }
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(body.toString("utf8"));
    } catch {
      return res.status(400).json({ error: "bad envelope" });
    }

    // 1b. Shape guard: reject valid JSON lacking the envelope shape.
    if (
      typeof parsed !== "object" || parsed === null ||
      typeof (parsed as { meta?: unknown }).meta !== "object" ||
      (parsed as { meta?: unknown }).meta === null ||
      typeof (parsed as { meta: Record<string, unknown> }).meta.sent_at !== "number" ||
      typeof (parsed as { meta: Record<string, unknown> }).meta.event_type !== "string"
    ) {
      return res.status(400).json({ error: "bad envelope" });
    }
    const env = parsed as { data: unknown; meta: Meta };

    // 2. Replay protection: reject stale deliveries.
    if (Date.now() - env.meta.sent_at > MAX_SKEW_MS) {
      console.warn(`stale, not process: event=${env.meta.event_type} id=${env.meta.id}`);
      return res.status(200).end();
    }

    console.log(`event=${env.meta.event_type} id=${env.meta.id}`);

    // 3. Dispatch on event type.
    switch (env.meta.event_type) {
      case "inspect_token": {
        const data = env.data as { token?: string };
        const userId = stripBearer(data.token ?? "");
        return res.json({ user_id: userId, is_anonymous: userId === "", metadata: null });
      }

      case "handle_message": {
        const data = env.data as { input_type: string; data: string };
        const inBytes = Buffer.from(data.data, "base64");
        const result = dispatchMessage(data.input_type, inBytes);
        switch (result.kind) {
          case "error":
            // 4xx with {error} is surfaced to the client verbatim as an error frame.
            return res.status(400).json({ error: result.message });
          case "noReply":
            return res.json({ output_type: "", data: "" });
          case "reply":
            if (result.delaySec) await sleep(result.delaySec * 1000);
            return res.json({
              output_type: result.outputType,
              data: Buffer.from(result.data).toString("base64"),
            });
        }
        return; // unreachable; satisfies noImplicitReturns
      }

      case "on_new_connection":
        return res.status(200).end(); // 2xx admits the connection

      case "on_new_connection_established":
      case "on_close_connection": {
        const auth = (env.data as { auth?: { user_id?: string } }).auth;
        scheduleSessionInfoUpdate(auth?.user_id ?? "");
        return res.status(200).end();
      }

      default: // other async lifecycle events: acknowledge receipt
        return res.status(200).end();
    }
  },
);

await loadPublicKey();
startClock(admin, DEFAULT_USER_ID);
const server = app.listen(PORT);
server.on("listening", () => console.log(`pw-server-hooks backend listening on :${PORT}`));
server.on("error", (err: NodeJS.ErrnoException) => {
    // Without this handler an EADDRINUSE (e.g. the 01-echo backend already
    // holds :9000) is swallowed: the process stays alive on the clock timer
    // but never binds, so webhooks silently hit the other backend and fail
    // signature verification. Fail loud instead.
    if (err.code === "EADDRINUSE") {
        console.error(`port :${PORT} is already in use — is another pw-server backend (e.g. 01-echo) running? Set PORT to a free port.`);
    } else {
        console.error(`failed to bind :${PORT}: ${String(err)}`);
    }
    process.exit(1);
});
