import { usePipewaveMessageHistory } from "@pipewave/reactpkg/hooks";

const COUNTER = "COUNTER";
const decoder = new TextDecoder();

export function UnixTimestampCounter() {
    const history = usePipewaveMessageHistory<string>(COUNTER, {
        decode: (bytes) => decoder.decode(bytes),
        maxSize: 500,
    });

    return (
        <div>
            <p>
                Show unix timestamp from server push. Max 500 entries.
            </p>
            {history.length === 0 ? (
                <p style={{ color: "#aaa" }}>No events yet…</p>
            ) : (
                <ul
                    style={{
                        listStyle: "none",
                        padding: 0,
                        maxHeight: 200,
                        overflowY: "auto",
                    }}
                >
                    {[...history].reverse().map((entry) => (
                        <li
                            key={entry.id}
                            style={{ padding: "2px 0", borderBottom: "1px solid #eee" }}
                        >
                            <small style={{ color: "#888" }}>
                                {entry.receivedAt.toLocaleTimeString()}
                            </small>{" "}
                            {entry.data}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
