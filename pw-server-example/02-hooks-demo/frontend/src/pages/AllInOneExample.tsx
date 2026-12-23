import { useState } from "react";
import {
  usePipewaveError,
  usePipewaveMessage,
  usePipewaveSend,
} from "@pipewave/react";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

export function AllInOneExample() {
  const [log, setLog] = useState<string[]>([]);
  const add = (line: string) => setLog((prev) => [line, ...prev]);

  const { send } = usePipewaveSend();
  usePipewaveMessage("PONG", async (data) => add(`← PONG ${decoder.decode(data)}`));
  usePipewaveError("PING", async (error) => add(`⚠ PING ${error}`));

  const handlePing = () => {
    const payload = new Date().toISOString();
    add(`→ PING ${payload}`);
    send({
      id: crypto.randomUUID(),
      msgType: "PING",
      data: encoder.encode(payload),
    }).catch((error) => add(`⚠ not sent: ${error.message}`));
  };

  return (
    <div>
      <p>Hooks combine freely in one component.</p>
      <button onClick={handlePing}>Send ping</button>
      <ul>
        {log.map((line, i) => (
          <li key={log.length - i}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
