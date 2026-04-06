import { useState } from "react";
import {
  usePipewaveError,
  usePipewaveMessage,
  usePipewaveSend,
} from "@pipewave/reactpkg/hooks";

const PING = "PING";
const PONG = "PONG";
const decoder = new TextDecoder();
const encoder = new TextEncoder();

export function AllInOneExample() {
  const [log, setLog] = useState<string[]>([]);
  const { send } = usePipewaveSend();
  usePipewaveMessage(PONG, async (data) => {
    setLog((prev) => [...prev, `← PONG: ${decoder.decode(data)}`]);
  });
  usePipewaveError(PING, async (error) => {
    setLog((prev) => [...prev, `⚠ PING error: ${error}`]);
  });

  const handlePing = () => {
    const payload = new Date().toISOString();
    send({
      id: crypto.randomUUID(),
      msgType: PING,
      data: encoder.encode(payload),
    });
    setLog((prev) => [...prev, `→ PING: ${payload}`]);
  };

  return (
    <div>
      <p>
        Combines <code>usePipewaveSend</code> + <code>usePipewaveMessage</code>{" "}
        + <code>usePipewaveError</code> in one component. Sends{" "}
        <code>{PING}</code>, receives <code>{PONG}</code>, and captures errors —
        all in a single render cycle.
      </p>
      <button onClick={handlePing}>Send Ping</button>
      <ul
        style={{
          listStyle: "none",
          padding: 0,
          maxHeight: 160,
          overflowY: "auto",
        }}
      >
        {[...log].reverse().map((entry, i) => (
          <li
            key={i}
            style={{ padding: "2px 0", fontFamily: "monospace", fontSize: 13 }}
          >
            {entry}
          </li>
        ))}
      </ul>
    </div>
  );
}
