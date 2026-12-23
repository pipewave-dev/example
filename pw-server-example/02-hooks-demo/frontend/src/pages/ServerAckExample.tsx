import { useState } from "react";
import { usePipewaveMessage, usePipewaveSend } from "@pipewave/react";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function ServerAckExample() {
  const [log, setLog] = useState<string[]>([]);
  const add = (line: string) => setLog((prev) => [line, ...prev]);
  const { send } = usePipewaveSend();

  // An ordinary subscription. The SDK acknowledges the message by itself, before
  // this handler runs, so an ack means "received", not "handled".
  usePipewaveMessage("NOTICE", async (data) => add(`← ${decoder.decode(data)}`));
  usePipewaveMessage("ACK_RESULT", async (data) => add(`backend: ${decoder.decode(data)}`));

  const run = (target: string) => {
    send({
      id: crypto.randomUUID(),
      msgType: "ACK_DEMO",
      data: encoder.encode(target),
    }).catch((error) => add(`⚠ not sent: ${error.message}`));
  };

  return (
    <div>
      <p>
        The backend sends a notice and learns whether it arrived, using{" "}
        <code>ack_timeout_ms</code> of the admin API.
      </p>
      <button onClick={() => run("this session")}>Notify this session</button>{" "}
      <button onClick={() => run("a closed session")}>Notify a closed session</button>
      <ul>
        {log.map((line, i) => (
          <li key={log.length - i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
