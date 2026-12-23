import { useState } from "react";
import { usePipewaveSendWaitAck } from "@pipewave/react";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function RequestResponseExample() {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState("");
  const { sendWaitAck } = usePipewaveSendWaitAck(5000); // timeout in ms

  const handleSend = async () => {
    setResult("Waiting…");
    // The reply must have the same msgType. ackOk is false after the timeout, and
    // also when the message could not be sent. sendWaitAck never rejects.
    const { ackOk, data } = await sendWaitAck({
      id: crypto.randomUUID(),
      msgType: "REQ_RES",
      data: encoder.encode(query),
    });
    setResult(ackOk && data ? `✓ ${decoder.decode(data)}` : "✗ No reply in 5 seconds");
  };

  return (
    <div>
      <p>
        The backend needs one second per character, at most 6. Try <i>hi</i>, then{" "}
        <i>hello world</i>.
      </p>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="hi"
      />
      <button onClick={handleSend} disabled={!query || result === "Waiting…"}>
        Send
      </button>
      <p>{result}</p>
    </div>
  );
}
