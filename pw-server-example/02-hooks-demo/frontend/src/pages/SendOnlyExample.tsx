import { useState } from "react";
import { usePipewaveSend } from "@pipewave/react";

const encoder = new TextEncoder();

export function SendOnlyExample() {
  const { send } = usePipewaveSend();
  const [sent, setSent] = useState(0);

  const handleSend = async () => {
    try {
      // Resolves when the message is handed to the connection. That is not a
      // delivery receipt. Rejects when the connection is not open.
      await send({
        id: crypto.randomUUID(),
        msgType: "FIRE_AND_FORGET",
        data: encoder.encode(`ping #${sent + 1}`),
      });
      setSent((n) => n + 1);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div>
      <p>The backend logs the message and sends no reply.</p>
      <button onClick={handleSend}>Send</button>
      <p>Sent: {sent}</p>
    </div>
  );
}
