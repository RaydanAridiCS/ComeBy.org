import "server-only";

import { inspect } from "node:util";
import { safeError } from "@/lib/safe-error";

/**
 * Next.js and Better Auth print the errors they catch with `console.error`, next to our own
 * log line. Those prints would carry what `safeError` takes out, such as the guest's email in
 * a failed query. In production this makes every error printed that way go through it as well.
 */
export function guardConsole(target: Pick<Console, "error" | "warn"> = console): void {
  for (const method of ["error", "warn"] as const) {
    const print = target[method].bind(target);
    target[method] = (...args: unknown[]) => print(...args.map(safeArgument));
  }
}

function safeArgument(value: unknown): unknown {
  if (value instanceof Error) {
    const { stack, message, type, ...details } = safeError(value);
    const extra = Object.keys(details).length > 0 ? ` ${inspect(details, { depth: 4 })}` : "";
    return `${stack ?? `${type}: ${message}`}${extra}`;
  }
  return value;
}
