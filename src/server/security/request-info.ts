import "server-only";

import { isIPv6 } from "node:net";
import { headers } from "next/headers";
import { hmac } from "./crypto";

/**
 * Headers that can carry the visitor's address, most trustworthy first. Better Auth's own
 * limiter is given the same list (`advanced.ipAddress` in auth.ts), so both agree on who is
 * asking. Without it, everyone behind Cloudflare would share one sign-in allowance.
 */
export const CLIENT_IP_HEADERS = ["cf-connecting-ip", "x-forwarded-for", "x-real-ip"] as const;

/**
 * Best-effort client IP. Behind Cloudflare we trust `cf-connecting-ip`; behind a
 * normal reverse proxy (Coolify/Traefik) the first `x-forwarded-for` entry.
 */
export function clientIpFrom(requestHeaders: Headers): string {
  for (const name of CLIENT_IP_HEADERS) {
    const address = requestHeaders.get(name)?.split(",")[0]?.trim();
    if (address) return address;
  }
  return "unknown";
}

/**
 * The network behind an address. One home or phone gets a whole IPv6 /64 and can use any
 * address in it, so limits keyed on the full address could be dodged by switching addresses.
 * IPv4 addresses are used as they are.
 */
export function networkOf(ip: string): string {
  const address = ip.split("%")[0] ?? ip;
  if (!isIPv6(address)) return ip;
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped?.[1]) return mapped[1];

  const [head = "", tail] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  const groups = [...left, ...Array<string>(gap).fill("0"), ...right];
  const prefix = groups.slice(0, 4).map((group) => Number.parseInt(group, 16).toString(16));
  return `${prefix.join(":")}::/64`;
}

/** A salted hash of a request's network. Safe to store; can't be reversed to an IP. */
export function networkHash(requestHeaders: Headers): string {
  return hmac(`net:${networkOf(clientIpFrom(requestHeaders))}`);
}

/** `networkHash` of the request being handled. */
export async function networkFingerprint(): Promise<string> {
  return networkHash(await headers());
}
