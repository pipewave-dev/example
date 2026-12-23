import { useState } from "react";
import {
  PipewaveDebugger,
  PipewaveModuleConfig,
  PipewaveProvider,
} from "@pipewave/react";
import { Chat } from "./Chat";

// Two users on one page, so you can watch both sides. A real application has one
// provider, for the signed-in user.
const createConfig = (user: string) =>
  new PipewaveModuleConfig({
    backendEndpoint: "localhost:8080/pipewave", // no http:// or ws://
    insecure: true, // use http and ws, for local development only
    getAccessToken: async () => user, // this backend takes the token as the user name
    getInstanceID: async () => sessionId(user),
  });

// Identifies this browser tab. Keeping it across reloads lets the server replay
// messages that were sent while the tab was briefly gone. By default the SDK picks a
// new id on every page load.
function sessionId(user: string) {
  const key = `chat-session-${user}`;
  const id = sessionStorage.getItem(key) ?? crypto.randomUUID();
  sessionStorage.setItem(key, id);
  return id;
}

// Create configs once, at module scope: a new object means a new connection.
const alice = createConfig("alice");
const bob = createConfig("bob");

export default function App() {
  return (
    <main>
      <Panel user="alice" peer="bob" config={alice} />
      <Panel user="bob" peer="alice" config={bob} />
    </main>
  );
}

function Panel(props: {
  user: string;
  peer: string;
  config: PipewaveModuleConfig;
}) {
  const { user, peer, config } = props;
  const [joined, setJoined] = useState(user === "alice"); // bob starts offline

  return (
    <section>
      <h2>
        {user}{" "}
        <button onClick={() => setJoined(!joined)}>
          {joined ? "Leave" : "Join"}
        </button>
      </h2>
      {/* The SDK connects while a component that uses its hooks is mounted, and
          disconnects 3 seconds after the last one is gone. */}
      {joined && (
        <PipewaveProvider config={config}>
          <Chat peer={peer} />
          <PipewaveDebugger
            buttonLabel={`Debug ${user}`}
            buttonPosition={
              user === "alice"
                ? { bottom: 20, left: 20 }
                : { bottom: 20, right: 20 }
            }
            panelSide={user === "alice" ? "left" : "right"}
          />
        </PipewaveProvider>
      )}
    </section>
  );
}
