import { usePipewaveLatestMessage } from "@pipewave/reactpkg/hooks";

const SESSION_INFO_UPDATE = "SESSION_INFO_UPDATE";
const decoder = new TextDecoder();

interface SessionInfo {
  userID: string;
  instanceID: string;
  holderID: string;
  connectionType: string;
  status: string;
  connectedAt: string;
}

function parseSessionLines(raw: string): SessionInfo[] {
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const parts = line.split("|").map((p) => p.trim());
      return {
        userID: parts[0] ?? "",
        instanceID: parts[1] ?? "",
        holderID: parts[2] ?? "",
        connectionType: parts[3] ?? "",
        status: parts[4] ?? "",
        connectedAt: parts[5] ?? "",
      };
    });
}

export function LatestMessageExample() {
  const latest = usePipewaveLatestMessage<string>(SESSION_INFO_UPDATE, {
    decode: (bytes) => decoder.decode(bytes),
  });

  const sessions = latest ? parseSessionLines(latest.data) : [];

  return (
    <div>
      <p>
        Listens to <code>{SESSION_INFO_UPDATE}</code> — server pushes session
        info on connect/disconnect.
      </p>
      {latest ? (
        <div>
          <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>
            id: {latest.id} &nbsp;|&nbsp; received:{" "}
            {latest.receivedAt.toLocaleTimeString()}
          </p>
          {sessions.length === 0 ? (
            <p style={{ color: "var(--text-secondary)" }}>No active sessions.</p>
          ) : (
            <div
              style={{
                maxHeight: 280,
                overflowX: "auto",
                overflowY: "auto",
                border: "1px solid var(--border-primary)",
                borderRadius: 8,
                background: "var(--bg-card)",
              }}
            >
              <table
                style={{
                  borderCollapse: "collapse",
                  width: "100%",
                  minWidth: 720,
                  fontSize: 13,
                }}
              >
                <thead>
                  <tr>
                    {["UserID", "InstanceID", "HolderID", "ConnectionType", "Status", "ConnectedAt"].map(
                      (h) => (
                        <th
                          key={h}
                          style={{
                            textAlign: "left",
                            padding: "4px 8px",
                            borderBottom: "1px solid var(--border-primary)",
                            whiteSpace: "nowrap",
                            background: "var(--bg-card-muted)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s, i) => (
                    <tr key={i}>
                      <td
                        style={{
                          padding: "4px 8px",
                          whiteSpace: "nowrap",
                          borderBottom: "1px solid var(--border-primary)",
                        }}
                      >
                        {s.userID}
                      </td>
                      <td
                        style={{
                          padding: "4px 8px",
                          fontFamily: "monospace",
                          whiteSpace: "nowrap",
                          borderBottom: "1px solid var(--border-primary)",
                        }}
                      >
                        {s.instanceID}
                      </td>
                      <td
                        style={{
                          padding: "4px 8px",
                          fontFamily: "monospace",
                          whiteSpace: "nowrap",
                          borderBottom: "1px solid var(--border-primary)",
                        }}
                      >
                        {s.holderID}
                      </td>
                      <td
                        style={{
                          padding: "4px 8px",
                          whiteSpace: "nowrap",
                          borderBottom: "1px solid var(--border-primary)",
                        }}
                      >
                        {s.connectionType}
                      </td>
                      <td
                        style={{
                          padding: "4px 8px",
                          whiteSpace: "nowrap",
                          borderBottom: "1px solid var(--border-primary)",
                        }}
                      >
                        {s.status}
                      </td>
                      <td
                        style={{
                          padding: "4px 8px",
                          whiteSpace: "nowrap",
                          borderBottom: "1px solid var(--border-primary)",
                        }}
                      >
                        {s.connectedAt}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <p style={{ color: "var(--text-secondary)" }}>Waiting for first update…</p>
      )}
    </div>
  );
}
