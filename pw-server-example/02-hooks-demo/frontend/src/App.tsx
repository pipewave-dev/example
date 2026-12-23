import { useState } from "react";
import { AllInOneExample } from "./pages/AllInOneExample";
import { ConnectionStatusExample } from "./pages/ConnectionStatusExample";
import { ErrorSubscribeExample } from "./pages/ErrorSubscribeExample";
import { LatestMessageExample } from "./pages/LatestMessageExample";
import { MessageHistoryExample } from "./pages/MessageHistoryExample";
import { MessageSubscribeExample } from "./pages/MessageSubscribeExample";
import { RequestResponseExample } from "./pages/RequestResponseExample";
import { SendOnlyExample } from "./pages/SendOnlyExample";
import { ServerAckExample } from "./pages/ServerAckExample";

const DEMOS = [
  {
    title: "1. Connection status",
    hook: "usePipewaveConnectionInfo",
    Demo: ConnectionStatusExample,
  },
  {
    title: "2. Send only",
    hook: "usePipewaveSend",
    Demo: SendOnlyExample,
  },
  {
    title: "3. Subscribe to a message type",
    hook: "usePipewaveMessage",
    Demo: MessageSubscribeExample,
  },
  {
    title: "4. Subscribe to errors",
    hook: "usePipewaveError",
    Demo: ErrorSubscribeExample,
  },
  {
    title: "5. Latest message (server push)",
    hook: "usePipewaveLatestMessage",
    Demo: LatestMessageExample,
  },
  {
    title: "6. Message history (server push)",
    hook: "usePipewaveMessageHistory",
    Demo: MessageHistoryExample,
  },
  {
    title: "7. Request and reply",
    hook: "usePipewaveSendWaitAck",
    Demo: RequestResponseExample,
  },
  {
    title: "8. All in one",
    hook: "usePipewaveSend, usePipewaveMessage, usePipewaveError",
    Demo: AllInOneExample,
  },
  {
    title: "9. Acknowledged server push",
    hook: "usePipewaveMessage",
    Demo: ServerAckExample,
  },
];

export default function App() {
  return (
    <div className="container">
      <h1>Pipewave hooks demo</h1>
      <p>
        Each card is one file in <code>src/pages</code>. Click <b>Mount</b> to
        render it.
      </p>
      <ul>
        <li>
          The connection opens when the first card is mounted, and closes 3
          seconds after the last one is unmounted.
        </li>
        <li>
          All cards share that connection. The PW button at the bottom left opens
          a panel that shows its frames and can cut it.
        </li>
        <li>
          Messages sent while you are briefly disconnected arrive after the
          reconnect. To see it, mount card 6, click Disconnect in the panel, wait a
          few seconds and click Connect: the missed ticks arrive at once.
        </li>
      </ul>
      <div className="card-grid">
        {DEMOS.map((demo) => (
          <DemoCard key={demo.title} {...demo} />
        ))}
      </div>
    </div>
  );
}

function DemoCard({ title, hook, Demo }: (typeof DEMOS)[number]) {
  const [mounted, setMounted] = useState(false);
  return (
    <section className="card">
      <header>
        <div>
          <h2>{title}</h2>
          <code>{hook}</code>
        </div>
        <button onClick={() => setMounted(!mounted)}>
          {mounted ? "Unmount" : "Mount"}
        </button>
      </header>
      {mounted && <Demo />}
    </section>
  );
}
