import { useRef, useState } from "react";
import { decode, encode } from "@msgpack/msgpack";
import {
  usePipewaveConnectionInfo,
  usePipewaveMessage,
  usePipewaveSend,
  usePipewaveSendWaitAck,
} from "@pipewave/react";

interface Message {
  id: string;
  mine: boolean;
  text: string;
  time: Date;
  status: "pending" | "sent" | "failed";
  reason?: string;
}

const TICKS = { pending: "…", sent: "✓", failed: "✗" };

export function Chat({ peer }: { peer: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [peerTyping, setPeerTyping] = useState(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastTypingSent = useRef(0);

  const { status, isConnected, isSuspended, resetRetryCount } =
    usePipewaveConnectionInfo();
  const { send } = usePipewaveSend();
  const { sendWaitAck } = usePipewaveSendWaitAck(5000);

  usePipewaveMessage("CHAT_INCOMING_MSG", async (data, id) => {
    const msg = decode(data) as { content: string; timestamp: number };
    setMessages((prev) => [
      ...prev,
      {
        id,
        mine: false,
        text: msg.content,
        time: new Date(msg.timestamp * 1000),
        status: "sent",
      },
    ]);
    setPeerTyping(false);
  });

  usePipewaveMessage("CHAT_USER_TYPING", async () => {
    setPeerTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setPeerTyping(false), 3000);
  });

  const sendMessage = async () => {
    const text = input.trim();
    if (!isConnected || !text) return;

    const id = crypto.randomUUID();
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id, mine: true, text, time: new Date(), status: "pending" },
    ]);

    // Resolves when the server replies to this id, or after the 5 second timeout.
    // It never rejects.
    const { ackOk, data } = await sendWaitAck({
      id,
      msgType: "CHAT_SEND_MSG",
      data: encode({ to_user_id: peer, content: text }),
    });
    const reply =
      ackOk && data
        ? (decode(data) as { ok: boolean; reason: string })
        : { ok: false, reason: "no reply from the server" };

    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === id
          ? { ...msg, status: reply.ok ? "sent" : "failed", reason: reply.reason }
          : msg,
      ),
    );
  };

  const handleInput = (text: string) => {
    setInput(text);
    // At most one typing hint per second.
    if (!isConnected || Date.now() - lastTypingSent.current < 1000) return;
    lastTypingSent.current = Date.now();
    send({
      id: crypto.randomUUID(),
      msgType: "CHAT_TYPING",
      data: encode({ to_user_id: peer }),
    }).catch(console.error);
  };

  return (
    <>
      <p className="status">
        {status} {isSuspended && <button onClick={resetRetryCount}>Retry</button>}
      </p>

      <ul className="messages">
        {messages.map((msg) => (
          <li key={msg.id} className={msg.mine ? "mine" : ""}>
            <span>{msg.text}</span>
            <small>
              {msg.time.toLocaleTimeString()}
              {msg.mine && ` ${TICKS[msg.status]}`}
              {msg.status === "failed" && ` ${msg.reason}`}
            </small>
          </li>
        ))}
      </ul>
      <p className="status">{peerTyping && `${peer} is typing…`}</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
      >
        <input
          value={input}
          onChange={(e) => handleInput(e.target.value)}
          placeholder={`Message ${peer}`}
        />
        <button disabled={!isConnected || !input.trim()}>Send</button>
      </form>
    </>
  );
}
