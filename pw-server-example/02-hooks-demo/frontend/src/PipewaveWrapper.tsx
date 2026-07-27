import {
  PipewaveProvider,
  PipewaveModuleConfig,
  PipewaveDebugger,
} from "@pipewave/react";

// Server mode: the browser connects to the pipewave-server container's client
// listener (host port 8082). In embedded mode this pointed at the Go app's
// mounted mux; the client-facing surface is otherwise identical.
const config = new PipewaveModuleConfig({
  backendEndpoint: "localhost:8082",
  enableLongPollingFallback: true,
  insecure: true,
  getAccessToken: async () => "default",
  retry: {
    maxRetry: 5,
    initialRetryDelay: 1000,
    maxRetryDelay: 3000,
  },
});

export default function PipewaveWrapper(props: React.PropsWithChildren) {
  return (
    <PipewaveProvider config={config}>
      <div className="app-layout">
        <PipewaveDebugger layoutMode="docked" />
        <main className="main-content">{props.children}</main>
      </div>
    </PipewaveProvider>
  );
}
