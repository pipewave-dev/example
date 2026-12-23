import {
  PipewaveProvider,
  PipewaveModuleConfig,
  PipewaveDebugger,
} from "@pipewave/react";

// Keep the config at module scope: a new object means a new connection.
const config = new PipewaveModuleConfig({
  backendEndpoint: "localhost:8082", // pipewave-server. No http:// or ws://
  insecure: true, // use http and ws, for local development only
  // Return your real access token here. This backend takes it as the user name.
  getAccessToken: async () => "default",
  // Give up after 5 failed attempts. The status is then SUSPEND, see card 1.
  retry: { maxRetry: 5, initialRetryDelay: 1000, maxRetryDelay: 3000 },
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
