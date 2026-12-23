import express from "express";
import { echoReply } from "./echo.ts";
import { fetchPublicKey, verifySignature } from "./verify.ts";

const PORT = 9000;
const ADMIN_URL = "http://localhost:8081";
const API_KEY = "dev-only-api-key"; // SERVER.API_KEYS in infra/server-config.yaml
const MAX_AGE_MS = 5 * 60 * 1000;

const publicKey = await fetchPublicKey(ADMIN_URL, API_KEY);
const app = express();

// pipewave-server sends every event to this one URL. The signature covers the raw
// bytes, so read the body unparsed.
app.post("/pipewave/callback", express.raw({ type: "*/*", limit: "2mb" }), (req, res) => {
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
      if (data.input_type !== "ECHO_REQ") {
        // The error text of a 4xx response reaches the client.
        res.status(400).json({ error: `unsupported message type: ${data.input_type}` });
        return;
      }
      // Payloads are base64 in JSON. The bytes inside are yours, here plain text.
      const message = Buffer.from(data.data, "base64").toString();
      const reply = echoReply(message, new Date());
      res.json({ output_type: "ECHO_RES", data: Buffer.from(reply).toString("base64") });
      return;
    }

    default:
      // on_new_connection: any 2xx admits the connection. Other events: 2xx means
      // received, anything else makes pipewave-server retry.
      res.status(200).end();
  }
});

app.listen(PORT, (error) => {
  if (error) throw error; // for example, the port is in use
  console.log(`listening on http://localhost:${PORT}`);
});
