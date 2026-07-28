import express from "express";
import type { Request, Response } from "express";
import { echoReply, stripBearer, MSG_TYPE_ECHO_REQ } from "./echo.ts";
import { verifySignature } from "./verify.ts";

const PORT = Number(process.env.PORT ?? 9000);
const ADMIN_URL = process.env.PIPEWAVE_ADMIN_URL ?? "http://localhost:8081";
const API_KEY = process.env.PIPEWAVE_API_KEY ?? "change-me";
const MAX_SKEW_MS = 5 * 60 * 1000;

interface Meta {
    sent_at: number;
    id: string;
    event_type: string;
}

// Fetch the webhook public key once from the admin API. Falls back to the
// PIPEWAVE_PUBLIC_KEY env var; empty string disables verification (dev only).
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
        console.warn(
            `could not load public key (${String(err)}); signature verification DISABLED (dev only)`,
        );
        publicKeyB64 = null;
    }
}

const app = express();

app.post(
    "/pipewave/callback",
    express.raw({ type: "*/*", limit: "1mb" }),
    (req: Request, res: Response) => {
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

        // 1b. Shape guard: reject a syntactically-valid JSON body that doesn't
        // carry the envelope shape we depend on below (e.g. `{}`).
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
            return res.status(200).end(); // Return http status 200 to indecate the server doesn't retry this message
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
                if (data.input_type !== MSG_TYPE_ECHO_REQ) {
                    return res.status(400).json({ error: `unsupported message type: ${data.input_type}` });
                }
                const inBytes = Buffer.from(data.data, "base64");
                const { outputType, data: outBytes } = echoReply(inBytes, new Date());
                return res.json({
                    output_type: outputType,
                    data: Buffer.from(outBytes).toString("base64"),
                });
            }

            case "on_new_connection":
                return res.status(200).end(); // 2xx admits the connection

            default: // async lifecycle events: acknowledge receipt
                return res.status(200).end();
        }
    },
);

await loadPublicKey();
const server = app.listen(PORT);
server.on("listening", () => console.log(`pw-server-echo backend listening on :${PORT}`));
server.on("error", (err: NodeJS.ErrnoException) => {
    // Without this handler an EADDRINUSE (e.g. the 02-hooks-demo backend
    // already holds :9000) is swallowed: the process stays alive but never
    // binds, so webhooks silently hit the other backend and fail signature
    // verification. Fail loud instead.
    if (err.code === "EADDRINUSE") {
        console.error(`port :${PORT} is already in use — is another pw-server backend (e.g. 02-hooks-demo) running? Set PORT to a free port.`);
    } else {
        console.error(`failed to bind :${PORT}: ${String(err)}`);
    }
    process.exit(1);
});
