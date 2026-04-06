import { usePipewaveMessageHistory } from "@pipewave/reactpkg/hooks";

const NEVER_STOP_CLOCK = "NEVER_STOP_CLOCK";
const decoder = new TextDecoder();

export function UnixTimestampCounter() {
  const history = usePipewaveMessageHistory<string>(NEVER_STOP_CLOCK, {
    decode: (bytes) => decoder.decode(bytes),
    maxSize: 15, // keep the last 15 never-stop-clock ticks in memory (optional, default: 100)
  });

  return (
    <div>
      <p>
        Listens to <code>{NEVER_STOP_CLOCK}</code> — server pushes a unix
        timestamp every 2 seconds.
      </p>
      {history.length > 0 ? (
        <div
          style={{
            maxHeight: 220,
            overflowY: "auto",
            paddingRight: 8,
          }}
        >
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {[...history].reverse().map((entry) => (
              <li key={entry.id} style={{ padding: "4px 0" }}>
                <strong>{entry.data}</strong>
                <span style={{ color: "#888", fontSize: 13, marginLeft: 8 }}>
                  received: {entry.receivedAt.toLocaleTimeString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p style={{ color: "#aaa" }}>Waiting for first tick…</p>
      )}
    </div>
  );
}
