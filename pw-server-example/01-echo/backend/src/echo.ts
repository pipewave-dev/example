const encoder = new TextEncoder();

export const MSG_TYPE_ECHO_REQ = "ECHO_REQ";
export const MSG_TYPE_ECHO_RES = "ECHO_RES";

/** 24-hour HH:MM:SS in local time — matches Go's time.TimeOnly used by 01-echo. */
function timeOnly(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/** Pure echo logic: wrap the incoming text, same shape as 01-echo's handleMsg. */
export function echoReply(
  msgBytes: Uint8Array,
  now: Date,
): { outputType: string; data: Uint8Array } {
  const msg = new TextDecoder().decode(msgBytes);
  return {
    outputType: MSG_TYPE_ECHO_RES,
    data: encoder.encode(`Got [${msg}] at ${timeOnly(now)}`),
  };
}

/** Trim whitespace and a leading "Bearer " — mirrors 01-echo's trimToken. */
export function stripBearer(token: string): string {
  let t = token.trim();
  if (t.startsWith("Bearer ")) t = t.slice("Bearer ".length);
  return t.trim();
}
