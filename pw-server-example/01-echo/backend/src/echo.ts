const pad = (n: number) => String(n).padStart(2, "0");

/** The application logic: `hello` becomes `Got [hello] at 09:05:03`. */
export function echoReply(message: string, now: Date): string {
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(pad).join(":");
  return `Got [${message}] at ${time}`;
}
