import { useState } from "react";
import { usePipewaveSendWaitAck } from "@pipewave/reactpkg/hooks";

const REQ_RES = "REQ_RES";
const encoder = new TextEncoder();

export function RequestResponseExample() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"idle" | "waiting" | "ack" | "timeout">(
    "idle",
  );
  const [res, setRes] = useState<string | null>(null);

  const { sendWaitAck } = usePipewaveSendWaitAck(5000);

  const handleReq = async () => {
    if (!query.trim()) return;
    setStatus("waiting");
    const id = crypto.randomUUID();
    const { ackOk, data } = await sendWaitAck({
      id,
      msgType: REQ_RES,
      data: encoder.encode(query),
    });

    if (data) {
      const response = new TextDecoder().decode(data);
      setRes(response);
    }
    setStatus(ackOk ? "ack" : "timeout");
  };

  return (
    <div>
      <p>
        Sends <code>{REQ_RES}</code> and awaits an Ack — a{" "}
        <code>{REQ_RES}</code> response whose <code>ReturnToId</code> matches
        the sent <code>id</code>. Timeout: <strong>5s</strong>.
      </p>
      <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>
        <strong>Backend rule:</strong> messages shorter than 5 characters get an
        immediate Ack; 5+ characters simulate a slow response that exceeds the
        timeout. Try <em>"hi"</em> vs <em>"hello world"</em>.
      </p>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder='e.g. "hi" (ack) or "hello world" (timeout)'
          style={{ flex: 1, padding: 6 }}
        />
        <button
          onClick={handleReq}
          disabled={status === "waiting" || !query.trim()}
        >
          {status === "waiting" ? "Waiting…" : "Search"}
        </button>
      </div>
      {status === "ack" && <p style={{ color: "green" }}>✓ Ack received</p>}
      {status === "timeout" && (
        <p style={{ color: "red" }}>✗ Timeout (no Ack in 5s)</p>
      )}
      {res && <p>{res}</p>}
    </div>
  );
}
