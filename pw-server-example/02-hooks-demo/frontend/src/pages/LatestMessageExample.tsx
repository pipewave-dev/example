import { usePipewaveLatestMessage } from "@pipewave/react";

const decoder = new TextDecoder();

// One line per session: user | instance | holder | transport | status | connected at
function decodeSessions(bytes: Uint8Array): string[][] {
  return decoder
    .decode(bytes)
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split(" | "));
}

export function LatestMessageExample() {
  // Keeps only the newest message. null until the first one arrives.
  const latest = usePipewaveLatestMessage("SESSION_INFO_UPDATE", {
    decode: decodeSessions,
  });

  if (!latest) return <p>Waiting for the first update…</p>;

  return (
    <div>
      <p>
        The backend pushes your sessions whenever one opens or closes. Open this
        page in a second tab and mount a card there. A closed session stays listed
        as <i>temp_disconnected</i> for a while, because it may reconnect.
      </p>
      <table>
        <thead>
          <tr>
            <th>session</th>
            <th>held by</th>
            <th>transport</th>
            <th>status</th>
          </tr>
        </thead>
        <tbody>
          {latest.data.map(([, instance, holder, transport, status]) => (
            <tr key={instance}>
              <td>{instance}</td>
              <td>{holder}</td>
              <td>{transport}</td>
              <td>{status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
