import { usePipewaveConnectionInfo } from "@pipewave/react";

export function ConnectionStatusExample() {
  const { status, isConnected, isSuspended, transport, resetRetryCount } =
    usePipewaveConnectionInfo();

  return (
    <div>
      <p>
        status: <b className={isConnected ? "ok" : "error"}>{status}</b>
      </p>
      {/* "ws" for WebSocket, "lp" for long polling */}
      <p>transport: {transport}</p>
      {/* SUSPEND means the SDK gave up reconnecting and waits for the user. */}
      <button onClick={resetRetryCount} disabled={!isSuspended}>
        Retry
      </button>
    </div>
  );
}
