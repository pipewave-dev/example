import {
  PipewaveProvider,
  PipewaveModuleConfig,
  PipewaveDebugger,
} from "@pipewave/react";

// Keep the config at module scope: a new object means a new connection.
const config = new PipewaveModuleConfig({
  backendEndpoint: "localhost:8080", // pipewave-server, no http:// or ws://
  insecure: true, // use http and ws, for local development only
  // Return your real access token here. This backend takes it as the user name.
  getAccessToken: async () => "default",
});

export default function PipewaveWrapper(props: React.PropsWithChildren) {
  return (
    <PipewaveProvider config={config}>
      {props.children}
      {/* Optional: shows frames and connection state. Remove it in production. */}
      <PipewaveDebugger layoutMode="overlay" />
    </PipewaveProvider>
  );
}
