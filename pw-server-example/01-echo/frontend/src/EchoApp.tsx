import {
  usePipewaveSend,
  usePipewaveConnectionInfo,
  usePipewaveMessage,
} from "@pipewave/react";
import { useState } from "react";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function InputArea({ isConnected }: { isConnected: boolean }) {
  const [input, setInput] = useState("");
  const { send } = usePipewaveSend();
  const canSend = isConnected && input.trim() !== "";

  const handleSend = () => {
    if (!canSend) return;
    send({
      id: crypto.randomUUID(),
      msgType: "ECHO_REQ",
      data: encoder.encode(input),
    }).catch(console.error); // rejects when the connection is not open
    setInput("");
  };

  return (
    <div>
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSend()}
        placeholder="Type a message..."
      />
      <button onClick={handleSend} disabled={!canSend}>
        Send
      </button>
    </div>
  );
}

export default function EchoApp() {
  const [messages, setMessages] = useState<string[]>([]);
  const { status, isConnected, isSuspended, resetRetryCount } =
    usePipewaveConnectionInfo();

  usePipewaveMessage("ECHO_RES", async (data) => {
    setMessages((prev) => [...prev, decoder.decode(data)]);
  });

  return (
    <div>
      <InputArea isConnected={isConnected} />
      <p>
        Status:{" "}
        <span style={{ color: isConnected ? "green" : "red" }}>{status}</span>
      </p>
      {/* SUSPEND means the SDK gave up reconnecting and waits for the user. */}
      {isSuspended && <button onClick={resetRetryCount}>Retry</button>}
      {messages.map((msg, i) => (
        <p key={i}>{msg}</p>
      ))}
    </div>
  );
}
