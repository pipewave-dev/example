import { usePipewaveMessageHistory } from "@pipewave/react";

const decoder = new TextDecoder();

export function MessageHistoryExample() {
  // Keeps the newest `maxSize` messages, oldest first.
  const history = usePipewaveMessageHistory("NEVER_STOP_CLOCK", {
    decode: (bytes) => decoder.decode(bytes),
    maxSize: 15,
  });

  return (
    <div>
      <p>The backend pushes a timestamp every 2 seconds.</p>
      <ul>
        {history.toReversed().map((entry) => (
          <li key={entry.id}>
            {entry.data}, received {entry.receivedAt.toLocaleTimeString()}
          </li>
        ))}
      </ul>
    </div>
  );
}
