import { useState } from "react";
import { usePipewaveSend, usePipewaveMessage } from "@pipewave/react";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

export function MessageSubscribeExample() {
  const { send } = usePipewaveSend();
  const [messages, setMessages] = useState<string[]>([]);
  const [input, setInput] = useState("");

  // Runs for every ECHO_RESPONSE. The handler always sees the latest render, so it
  // needs no useCallback.
  usePipewaveMessage("ECHO_RESPONSE", async (data) => {
    setMessages((prev) => [...prev, decoder.decode(data)]);
  });

  const handleSend = () => {
    if (!input.trim()) return;
    send({
      id: crypto.randomUUID(),
      msgType: "ECHO",
      data: encoder.encode(input),
    }).catch(console.error);
    setInput("");
  };

  return (
    <div>
      <p>The backend echoes what you send.</p>
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSend()}
        placeholder="Type to echo..."
      />
      <button onClick={handleSend}>Echo</button>
      <ul>
        {messages.map((m, i) => (
          <li key={i}>{m}</li>
        ))}
      </ul>
    </div>
  );
}
