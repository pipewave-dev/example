import { usePipewaveConnectionInfo } from "@pipewave/reactpkg/hooks";

export function ConnectionStatusExample() {
  const {
    status,
    isConnected,
    isReconnecting,
    transport,
    isSuspended,
    resetRetryCount,
  } = usePipewaveConnectionInfo();

  const badgeColor = isConnected
    ? "var(--status-success)"
    : isReconnecting
      ? "var(--status-warning)"
      : isSuspended
        ? "var(--status-error)"
        : "var(--text-secondary)";

  return (
    <div>
      <p>
        <strong>transport:</strong>{" "}
        {transport ?? <em>N/A (not yet connected)</em>}
      </p>
      <p>
        <strong>status:</strong>{" "}
        <span style={{ color: badgeColor, fontWeight: "bold" }}>{status}</span>
      </p>
      <p>isConnected: {String(isConnected)}</p>
      <p>isReconnecting: {String(isReconnecting)}</p>
      <p>isSuspended: {String(isSuspended)}</p>
      <button
        onClick={resetRetryCount}
        disabled={!isSuspended}
        style={{ marginTop: 12 }}
      >
        Reset Retry Count
      </button>
    </div>
  );
}
