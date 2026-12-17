import { describe, expect, it, vi } from "vitest";
import { clientIpFrom, networkHash, networkOf } from "@/server/security/request-info";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const from = (entries: Record<string, string>) => clientIpFrom(new Headers(entries));

describe("clientIpFrom", () => {
  it("believes Cloudflare over a forwarded chain a visitor can write to", () => {
    expect(
      from({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "10.9.9.9, 172.70.1.1" }),
    ).toBe("203.0.113.7");
  });

  it("falls back to the first forwarded address, then x-real-ip", () => {
    expect(from({ "x-forwarded-for": " 198.51.100.4 , 10.0.0.1" })).toBe("198.51.100.4");
    expect(from({ "x-forwarded-for": "", "x-real-ip": "198.51.100.9" })).toBe("198.51.100.9");
    expect(from({})).toBe("unknown");
  });
});

describe("networkOf", () => {
  it("treats every address in one IPv6 /64 as the same network", () => {
    const network = networkOf("2001:db8:1:2::1");
    expect(networkOf("2001:0DB8:0001:0002:abcd:ef01:2345:6789")).toBe(network);
    expect(networkOf("2001:db8:1:2:ffff::")).toBe(network);
    expect(networkOf("2001:db8:1:3::1")).not.toBe(network);
  });

  it("handles a gap inside the network part, loopback and scoped addresses", () => {
    expect(networkOf("2001:db8::5")).toBe("2001:db8:0:0::/64");
    expect(networkOf("::1")).toBe("0:0:0:0::/64");
    expect(networkOf("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
  });

  it("leaves IPv4 alone, also when it is written as IPv6", () => {
    expect(networkOf("203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("unknown")).toBe("unknown");
  });
});

describe("networkHash", () => {
  const hash = (ip: string) => networkHash(new Headers({ "cf-connecting-ip": ip }));

  it("gives one person switching IPv6 addresses one identity, and never shows the address", () => {
    expect(hash("2001:db8:1:2::1")).toBe(hash("2001:db8:1:2::99"));
    expect(hash("203.0.113.7")).not.toBe(hash("203.0.113.8"));
    expect(hash("203.0.113.7")).not.toContain("203");
  });
});
