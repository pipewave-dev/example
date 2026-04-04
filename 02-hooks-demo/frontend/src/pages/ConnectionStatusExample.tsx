import { usePipewaveStatus } from "@pipewave/reactpkg/hooks";

export function ConnectionStatusExample() {
  const { status, isConnected, isReconnecting, isSuspended } =
    usePipewaveStatus();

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
        <strong>status:</strong>{" "}
        <span style={{ color: badgeColor, fontWeight: "bold" }}>{status}</span>
      </p>
      <p>isConnected: {String(isConnected)}</p>
      <p>isReconnecting: {String(isReconnecting)}</p>
      <p>isSuspended: {String(isSuspended)}</p>
    </div>
  );
}
