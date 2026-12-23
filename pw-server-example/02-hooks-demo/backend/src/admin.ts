export interface Session {
  instance_id: string;
  holder_id: string; // the pipewave-server replica that holds the connection
  connection_type: string;
  status: string;
  connected_at: string;
}

/** The part of the pipewave-server admin REST API that this example uses. */
export class AdminClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  /** Sends to every session of the user. */
  async sendToUser(userId: string, msgType: string, payload: string): Promise<void> {
    await this.request("POST", "/api/v1/messages/user", {
      user_id: userId,
      msg_type: msgType,
      payload: Buffer.from(payload).toString("base64"),
    });
  }

  /**
   * Sends to one session and waits until its SDK confirms that the message arrived.
   * Resolves to false on timeout, and at once when the session does not exist.
   */
  async sendToSessionWithAck(
    userId: string,
    instanceId: string,
    msgType: string,
    payload: string,
    timeoutMs: number,
  ): Promise<boolean> {
    const body = await this.request<{ acked: boolean }>("POST", "/api/v1/messages/session", {
      user_id: userId,
      instance_id: instanceId,
      msg_type: msgType,
      payload: Buffer.from(payload).toString("base64"),
      ack_timeout_ms: timeoutMs,
    });
    return body.acked;
  }

  async getSessions(userId: string): Promise<Session[]> {
    const body = await this.request<{ sessions: Session[] | null }>("GET", `/api/v1/sessions/${encodeURIComponent(userId)}`);
    return body.sessions ?? [];
  }

  private async request<T>(method: string, path: string, body?: object): Promise<T> {
    const res = await fetch(this.baseUrl + path, {
      method,
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${await res.text()}`);
    return (await res.json()) as T;
  }
}
