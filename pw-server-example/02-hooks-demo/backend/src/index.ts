import express from "express";
import { AdminClient } from "./admin.ts";
import { handleMessage } from "./handlers.ts";
import { fetchPublicKey, verifySignature } from "./verify.ts";

const PORT = 9000;
const ADMIN_URL = "http://localhost:8083";
const API_KEY = "dev-only-api-key"; // SERVER.API_KEYS in infra/server-config.yaml
const MAX_AGE_MS = 5 * 60 * 1000;
const DEMO_USER = "default"; // the frontend always signs in as this user

interface Auth {
  user_id: string;
  instance_id: string;
}

const publicKey = await fetchPublicKey(ADMIN_URL, API_KEY);
const admin = new AdminClient(ADMIN_URL, API_KEY);
const app = express();

// pipewave-server sends every event to this one URL. The signature covers the raw
// bytes, so read the body unparsed.
app.post("/pipewave/callback", express.raw({ type: "*/*", limit: "2mb" }), async (req, res) => {
  // 1. Accept only requests signed by pipewave-server, and only recent ones.
  if (!verifySignature(publicKey, req.body, req.header("X-Pipewave-Signature") ?? "")) {
    res.status(401).json({ error: "bad signature" });
    return;
  }
  const { data, meta } = JSON.parse(req.body.toString());
  if (Date.now() - meta.sent_at > MAX_AGE_MS) {
    res.status(401).json({ error: "request too old" });
    return;
  }
  console.log(meta.event_type, meta.id);

  // 2. Handle the event.
  switch (meta.event_type) {
    case "inspect_token": {
      // Who is connecting? THIS IS NOT AUTHENTICATION: the token is the user name, so
      // anyone can be anyone. A real application verifies the token here.
      const userId = data.token.replace(/^Bearer /, "").trim();
      if (!userId) {
        res.status(401).json({ error: "missing token" });
        return;
      }
      res.json({ user_id: userId, is_anonymous: false });
      return;
    }

    case "handle_message": {
      if (data.input_type === "ACK_DEMO") {
        // Answer first. The acknowledgement comes from the same browser, so do not
        // make its message wait for it.
        res.json({ output_type: "", data: "" });
        void runAckDemo(data.auth, Buffer.from(data.data, "base64").toString());
        return;
      }
      const result = await handleMessage(data.input_type, Buffer.from(data.data, "base64"));
      if (result === null) {
        res.json({ output_type: "", data: "" }); // an empty type sends no reply
      } else if ("error" in result) {
        res.status(400).json({ error: result.error }); // this text reaches the client
      } else {
        res.json({ output_type: result.reply.type, data: result.reply.data.toString("base64") });
      }
      return;
    }

    case "on_new_connection_established":
    case "on_close_connection":
      res.status(200).end();
      sessionsChanged(data.auth);
      return;

    default:
      // on_new_connection: any 2xx admits the connection. Other events: 2xx means
      // received, anything else makes pipewave-server retry.
      res.status(200).end();
  }
});

// Sends a notice and waits until the browser has it, then reports the outcome.
async function runAckDemo(auth: Auth, target: string) {
  const instanceId = target === "this session" ? auth.instance_id : "closed-session";
  const started = Date.now();
  try {
    const acked = await admin.sendToSessionWithAck(
      auth.user_id, instanceId, "NOTICE", "Your order has shipped.", 3000,
    );
    await admin.sendToUser(
      auth.user_id, "ACK_RESULT", `${target}: acked=${acked} after ${Date.now() - started} ms`,
    );
  } catch (error) {
    console.error(error);
  }
}

// Pushes the list of sessions to all sessions of the user. The short delay lets
// pipewave-server finish adding or removing the session first.
function sessionsChanged(auth: Auth) {
  setTimeout(async () => {
    try {
      const sessions = await admin.getSessions(auth.user_id);
      const lines = sessions.map((s) =>
        [auth.user_id, s.instance_id, s.holder_id, s.connection_type, s.status, s.connected_at].join(" | "),
      );
      await admin.sendToUser(auth.user_id, "SESSION_INFO_UPDATE", lines.join("\n"));
    } catch (error) {
      console.error(error);
    }
  }, 500);
}

// Push a timestamp every 2 seconds. This needs no request from the browser.
setInterval(() => {
  const payload = `unix-ts: ${Math.floor(Date.now() / 1000)}`;
  admin.sendToUser(DEMO_USER, "NEVER_STOP_CLOCK", payload).catch(console.error);
}, 2000);

app.listen(PORT, (error) => {
  if (error) throw error; // for example, the port is in use
  console.log(`listening on http://localhost:${PORT}`);
});
