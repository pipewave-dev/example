import type { AdminSession } from "./session.ts";

/**
 * Thin client for the pipewave-server admin REST API (the server-mode
 * replacement for pw.Services() calls in embedded mode). Best-effort: every
 * method logs and swallows failures so a transient admin-API error never
 * crashes the webhook receiver.
 */
export class AdminClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
  }

  /** POST /api/v1/messages/user — push to every session of a user. */
  async sendToUser(userId: string, msgType: string, payload: Uint8Array): Promise<void> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/messages/user`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          user_id: userId,
          msg_type: msgType,
          payload: Buffer.from(payload).toString("base64"),
        }),
      });
      if (!res.ok) {
        console.warn(`sendToUser ${msgType} -> ${userId} failed: status ${res.status}`);
      }
    } catch (err) {
      console.warn(`sendToUser ${msgType} -> ${userId} error: ${String(err)}`);
    }
  }

  /** GET /api/v1/sessions/{user_id} — current sessions; [] on any failure. */
  async getUserSessions(userId: string): Promise<AdminSession[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/sessions/${encodeURIComponent(userId)}`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });
      if (!res.ok) {
        console.warn(`getUserSessions ${userId} failed: status ${res.status}`);
        return [];
      }
      const body = (await res.json()) as { sessions?: AdminSession[] };
      return body.sessions ?? [];
    } catch (err) {
      console.warn(`getUserSessions ${userId} error: ${String(err)}`);
      return [];
    }
  }
}
