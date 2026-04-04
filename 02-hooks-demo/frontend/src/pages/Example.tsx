import { useState } from "react";
import { ConnectionStatusExample } from "./ConnectionStatusExample";
import { ConnectionInfoExample } from "./ConnectionInfoExample";
import { SendOnlyExample } from "./SendOnlyExample";
import { MessageSubscribeExample } from "./MessageSubscribeExample";
import { ErrorSubscribeExample } from "./ErrorSubscribeExample";
import { LatestMessageExample } from "./LatestMessageExample";
import { MessageHistoryExample } from "./MessageHistoryExample";
import { RequestResponseExample } from "./RequestResponseExample";
import { AllInOneExample } from "./AllInOneExample";
import { ResetConnectionExample } from "./ResetConnectionExample";
import { WelcomeMessage } from "./WelcomeMessage";
import { UnixTimestampCounter } from "./UnixTimestampCounter";

function DemoSection({
    title,
    hook,
    children,
}: {
    title: string;
    hook: string;
    children: React.ReactNode;
}) {
    const [mounted, setMounted] = useState(false);

    return (
        <div className="demo-card">
            <div className="demo-card-header">
                <div>
                    <h2 className="demo-card-title">{title}</h2>
                    <code className="demo-card-hook">{hook}</code>
                </div>
                <button
                    onClick={() => setMounted((m) => !m)}
                    className={`btn-toggle ${mounted ? "btn-unmount" : "btn-mount"}`}
                >
                    {mounted ? "Unmount" : "Mount"}
                </button>
            </div>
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

export default function ExamplePage() {
    return (
        <div className="container">
            <h1>Pipewave React — Hook Examples</h1>
            <p>
                Each section is isolated. Use <strong>Mount / Unmount</strong> to
                observe how hooks initialise and clean up.
            </p>

            <div className="card-grid">
                <DemoSection title="Connection Status" hook="usePipewaveStatus">
                    <ConnectionStatusExample />
                </DemoSection>

                <DemoSection title="Welcome msg" hook="usePipewaveStatus">
                    <WelcomeMessage />
                </DemoSection>

                <DemoSection title="Reset Connection" hook="usePipewaveResetConnection">
                    <ResetConnectionExample />
                </DemoSection>

                <DemoSection
                    title="Connection Info"
                    hook="usePipewaveConnectionInfo"
                >
                    <ConnectionInfoExample />
                </DemoSection>

                <DemoSection title="Send Only (Fire & Forget)" hook="usePipewaveSend">
                    <SendOnlyExample />
                </DemoSection>

                <DemoSection title="Subscribe to Message Type" hook="usePipewaveMessage">
                    <MessageSubscribeExample />
                </DemoSection>

                <DemoSection title="Subscribe to Error Type" hook="usePipewaveError">
                    <ErrorSubscribeExample />
                </DemoSection>

                <DemoSection
                    title="Latest Message (Server Push)"
                    hook="usePipewaveLatestMessage"
                >
                    <LatestMessageExample />
                </DemoSection>

                <DemoSection
                    title="Message History (Server Push)"
                    hook="usePipewaveMessageHistory"
                >
                    <MessageHistoryExample />
                </DemoSection>

                <DemoSection title="Request → Ack" hook="usePipewaveSendWaitAck">
                    <RequestResponseExample />
                </DemoSection>

                <DemoSection title="All-in-One (send + receive)" hook="usePipewave">
                    <AllInOneExample />
                </DemoSection>

                <DemoSection title="Unix Timestamp Counter" hook="usePipewave">
                    <UnixTimestampCounter />
                </DemoSection>
            </div>
        </div>
    );
}
