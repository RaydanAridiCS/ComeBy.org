import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "@/config/limits";
import { auth } from "@/server/auth/auth";
import { resetDatabase } from "./support";

beforeEach(resetDatabase);

/** A request as it reaches the app in production: through Cloudflare, then the server's proxy. */
function post(path: string, visitor: string, body: Record<string, unknown>) {
  return auth.handler(
    new Request(`https://comeby.test/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://comeby.test",
        "cf-connecting-ip": visitor,
        // The edge and the proxy each add a hop, so this header lists several addresses.
        "x-forwarded-for": `${visitor}, 172.70.1.1`,
      },
      body: JSON.stringify(body),
    }),
  );
}

describe("auth limits behind Cloudflare", () => {
  it("counts sign-in attempts per visitor, not for the whole site", async () => {
    const attempt = (visitor: string) =>
      post("/sign-in/email", visitor, { email: "nobody@example.com", password: "wrong-password" });

    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) statuses.push((await attempt("203.0.113.7")).status);
    expect(statuses.slice(0, 10)).not.toContain(429);
    expect(statuses[10]).toBe(429);

    expect((await attempt("203.0.113.8")).status).not.toBe(429);
  });

  it("caps sign-ups per network per day, and an IPv6 home counts as one network", async () => {
    // Every attempt uses another address in the same /64. The per-minute limit sees one network
    // too, so this goes straight to the daily counter through a different network per minute.
    const { repositories } = await import("@/server/repositories");
    const { networkHash } = await import("@/server/security/request-info");
    const key = `signup:${networkHash(new Headers({ "cf-connecting-ip": "2001:db8:1:2::1" }))}`;
    for (let i = 0; i < LIMITS.signupsPerNetworkPerDay; i += 1) {
      await repositories.rateLimits.hit(key, 24 * 60 * 60 * 1000, new Date());
    }

    const signUp = (visitor: string) =>
      post("/sign-up/email", visitor, {
        name: "Lina",
        email: `lina-${visitor.replaceAll(":", "")}@example.com`,
        password: "a-long-enough-password",
      });

    const blocked = await signUp("2001:db8:1:2:9999::77");
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ code: "TOO_MANY_SIGNUPS" });
  });
});
