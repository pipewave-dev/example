import { useState } from "react";
import Prism from "prismjs";
import "prismjs/components/prism-typescript";
import "prismjs/themes/prism-tomorrow.css";
import { ConnectionStatusExample } from "./ConnectionStatusExample";
import { SendOnlyExample } from "./SendOnlyExample";
import { MessageSubscribeExample } from "./MessageSubscribeExample";
import { ErrorSubscribeExample } from "./ErrorSubscribeExample";
import { LatestMessageExample } from "./LatestMessageExample";
import { RequestResponseExample } from "./RequestResponseExample";
import { AllInOneExample } from "./AllInOneExample";
import { UnixTimestampCounter } from "./UnixTimestampCounter";

const SNIPPETS = {
  connectionStatus: `const {
  status,         // "connected" | "reconnecting" | "suspended" | ...
  isConnected,
  isReconnecting,
  isSuspended,
  transport,      // "websocket" | "longpolling" | undefined
  resetRetryCount,
} = usePipewaveConnectionInfo();`,

  sendOnly: `const { send } = usePipewaveSend();

send({
  id: crypto.randomUUID(),
  msgType: "FIRE_AND_FORGET",
  data: new TextEncoder().encode("ping"),
});`,

  messageSubscribe: `// Fires every time a message of type "ECHO_RESPONSE" arrives.
usePipewaveMessage("ECHO_RESPONSE", async (data) => {
  const text = new TextDecoder().decode(data);
  setMessages((prev) => [...prev, text]);
});`,

  errorSubscribe: `// Fires when the server sends an error frame for "ERROR_TEST".
usePipewaveError("ERROR_TEST", async (error, id) => {
  setErrors((prev) => [...prev, \`[\${id}] \${error}\`]);
});`,

  latestMessage: `// Always holds only the *most recent* message of the given type.
const latest = usePipewaveLatestMessage<string>("SESSION_INFO_UPDATE", {
  decode: (bytes) => new TextDecoder().decode(bytes),
});
// latest: { id, data, receivedAt } | undefined`,

  unixTimestamp: `// Same hook — here tracking high-frequency server ticks.
const history = usePipewaveMessageHistory<string>("NEVER_STOP_CLOCK", {
  decode: (bytes) => new TextDecoder().decode(bytes),
  maxSize: 15,
});`,

  requestResponse: `const { sendWaitAck } = usePipewaveSendWaitAck(5000); // 5 s timeout

const { ackOk, data } = await sendWaitAck({
  id: crypto.randomUUID(),
  msgType: "REQ_RES",
  data: new TextEncoder().encode(query),
});
// ackOk: boolean — false if timed out`,

  allInOne: `// Multiple hooks in one component — all scoped to the same connection.
const { send } = usePipewaveSend();

usePipewaveMessage("PONG", async (data) => {
  setLog((prev) => [...prev, \`← PONG: \${new TextDecoder().decode(data)}\`]);
});

usePipewaveError("PING", async (error) => {
  setLog((prev) => [...prev, \`⚠ PING error: \${error}\`]);
});`,
};

function DemoSection({
  title,
  hook,
  snippet,
  children,
}: {
  title: string;
  hook: string;
  snippet?: string;
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const highlightedSnippet =
    snippet && Prism.languages.typescript
      ? Prism.highlight(snippet, Prism.languages.typescript, "typescript")
      : "";

  return (
    <div className="demo-card">
      <div className="demo-card-header">
        <div>
          <h2 className="demo-card-title">{title}</h2>
          <code className="demo-card-hook">{hook}</code>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {snippet && (
            <button
              onClick={() => setShowCode((s) => !s)}
              className={`btn-toggle ${showCode ? "btn-unmount" : "btn-mount"}`}
              style={{ fontSize: 12 }}
            >
              {showCode ? "Hide Code" : "Show Code"}
            </button>
          )}
          <button
            onClick={() => setMounted((m) => !m)}
            className={`btn-toggle ${mounted ? "btn-unmount" : "btn-mount"}`}
          >
            {mounted ? "Unmount" : "Mount"}
          </button>
        </div>
      </div>
      {showCode && snippet && (
        <pre className="demo-card-snippet language-typescript">
          <code
            className="language-typescript"
            dangerouslySetInnerHTML={{ __html: highlightedSnippet }}
          />
        </pre>
      )}
      <div className="demo-card-content">
        {mounted ? (
          children
        ) : (
          <span style={{ fontStyle: "italic", color: "var(--text-secondary)" }}>
            Component unmounted — click <strong>Mount</strong> to render and
            activate the hook.
          </span>
        )}
      </div>
    </div>
  );
}

function ReadmeSection() {
  return (
    <details className="readme-card" open>
      <summary className="readme-summary">
        README for Demo Page
        <span className="readme-summary-hint">Click to collapse / expand</span>
      </summary>

      <div className="readme-content">
        <p>
          <strong>Note 1:</strong> The entire page is already wrapped by{" "}
          <code>PipewaveProvider</code> as shown below, so Pipewave hooks can be
          used anywhere on this page.
        </p>
        <pre className="readme-code">
          <code>{`<PipewaveProvider config={config}>
  <div className="app-layout">
    <PipewaveDebugger layoutMode="docked" />
    <main className="main-content">{props.children}</main>
  </div>
</PipewaveProvider>`}</code>
        </pre>

        <p>
          <strong>Note 2:</strong> Use <code>PipewaveDebugger</code> on the left
          side to monitor Pipewave events and state changes while testing the
          demos.
        </p>

        <p>
          <strong>Note 3:</strong> The websocket connection is established only
          when a component using Pipewave is mounted. After all components using
          Pipewave are unmounted, the websocket connection will automatically
          close after 3 seconds. This helps optimize performance and avoids
          keeping an unnecessary connection alive when no active component is
          using Pipewave.
        </p>

        <p>
          <strong>Note 4:</strong> Pipewave can automatically reconnect when the
          websocket connection is temporarily interrupted due to network issues
          or server-side problems. During that period, messages are temporarily
          buffered and automatically resent once the connection is restored,
          helping prevent data loss. The retention window for this temporary
          buffering is configured on the backend using{" "}
          <code>HEARTBEAT_CUTOFF</code> (2 minutes in this demo), measured from
          the last heartbeat received from the client, not from the moment the
          connection was lost. After that window expires, the buffered messages
          will be lost.
        </p>

        <p>
          You can test Pipewave&apos;s message recovery behavior by mounting{" "}
          <strong>Message History — Unix Timestamp</strong>, then using{" "}
          <code>PipewaveDebugger</code> to disable the network connection, wait
          for a while, and enable it again. This lets you observe how the
          buffered messages are resent. Once the connection is restored, the
          timestamps should continue smoothly instead of showing a gap.
        </p>
      </div>
    </details>
  );
}

export default function ExamplePage() {
  return (
    <div className="container">
      <h1>Pipewave React — Hook Examples</h1>
      <p>
        <strong>Pipewave</strong> is a real-time messaging library built on
        WebSocket with automatic long-polling fallback. It provides React hooks
        that handle connection management, message subscriptions, and
        request-response patterns — so you focus on app logic, not socket
        plumbing.
      </p>
      <p>
        Each card below demonstrates one hook in isolation. Click{" "}
        <strong>Mount</strong> to activate the hook and observe its lifecycle,
        and <strong>Show Code</strong> to see the minimal usage pattern.
      </p>

      <ReadmeSection />

      <div className="card-grid">
        {/* Step 1 — observe the connection */}
        <DemoSection
          title="1. Connection Status"
          hook="usePipewaveConnectionInfo"
          snippet={SNIPPETS.connectionStatus}
        >
          <ConnectionStatusExample />
        </DemoSection>

        {/* Step 2 — simplest send */}
        <DemoSection
          title="2. Send Only (Fire & Forget)"
          hook="usePipewaveSend"
          snippet={SNIPPETS.sendOnly}
        >
          <SendOnlyExample />
        </DemoSection>

        {/* Step 3 — simplest receive */}
        <DemoSection
          title="3. Subscribe to Message Type"
          hook="usePipewaveMessage"
          snippet={SNIPPETS.messageSubscribe}
        >
          <MessageSubscribeExample />
        </DemoSection>

        {/* Step 4 — error path */}
        <DemoSection
          title="4. Subscribe to Error Type"
          hook="usePipewaveError"
          snippet={SNIPPETS.errorSubscribe}
        >
          <ErrorSubscribeExample />
        </DemoSection>

        {/* Step 5 — server push, latest only */}
        <DemoSection
          title="5. Latest Message (Server Push)"
          hook="usePipewaveLatestMessage"
          snippet={SNIPPETS.latestMessage}
        >
          <LatestMessageExample />
        </DemoSection>

        {/* Step 6 — server push, history (high frequency) */}
        <DemoSection
          title="6. Message History — Unix Timestamp (every 2s)"
          hook="usePipewaveMessageHistory"
          snippet={SNIPPETS.unixTimestamp}
        >
          <UnixTimestampCounter />
        </DemoSection>

        {/* Step 7 — bidirectional ack */}
        <DemoSection
          title="7. Request → Ack"
          hook="usePipewaveSendWaitAck"
          snippet={SNIPPETS.requestResponse}
        >
          <RequestResponseExample />
        </DemoSection>

        {/* Step 8 — combine everything */}
        <DemoSection
          title="8. All-in-One (send + receive + error)"
          hook="usePipewaveSend · usePipewaveMessage · usePipewaveError"
          snippet={SNIPPETS.allInOne}
        >
          <AllInOneExample />
        </DemoSection>
      </div>
    </div>
  );
}
