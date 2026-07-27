/** One row of the admin API's GET /api/v1/sessions/{user_id} response.
 *  Note: no `user_id` — it is the path parameter. */
export interface AdminSession {
  instance_id: string;
  holder_id: string;
  connection_type: string;
  status: string;
  connected_at: string;
}

/**
 * Render sessions as the pipe-delimited text the SESSION_INFO_UPDATE frame
 * carries. The frontend's parseSessionLines expects 6 columns starting with
 * userID, so we prepend `userId` (the admin rows omit it). Sessions with an
 * empty instance_id are skipped — mirrors the Go demo's filter.
 */
export function formatSessionLines(userId: string, sessions: AdminSession[]): string {
  return sessions
    .filter((s) => s.instance_id !== "")
    .map((s) =>
      [userId, s.instance_id, s.holder_id, s.connection_type, s.status, s.connected_at].join(" | "),
    )
    .join("\n");
}
