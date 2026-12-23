import { useState } from "react";
import { usePipewaveSend, usePipewaveError } from "@pipewave/react";

const encoder = new TextEncoder();

export function ErrorSubscribeExample() {
  const { send } = usePipewaveSend();
  const [errors, setErrors] = useState<string[]>([]);

  // An error arrives under the type of the message that caused it.
  usePipewaveError("ERROR_TEST", async (error) => {
    setErrors((prev) => [...prev, error]);
  });

  const triggerError = () => {
    send({
      id: crypto.randomUUID(),
      msgType: "ERROR_TEST",
      data: encoder.encode("hello"),
    }).catch(console.error);
  };

  return (
    <div>
      <p>The backend answers this message with an error.</p>
      <button onClick={triggerError}>Trigger error</button>
      <ul className="error">
        {errors.map((e, i) => (
          <li key={i}>{e}</li>
        ))}
      </ul>
    </div>
  );
}
