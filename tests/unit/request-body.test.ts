import { describe, expect, it } from "vitest";
import { readBodyCapped } from "@/server/security/request-body";

const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/client-error", { method: "POST", body, headers });

function streamOf(parts: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part));
      controller.close();
    },
  });
}

describe("readBodyCapped", () => {
  it("returns the body when it fits, including text outside ASCII", async () => {
    expect(await readBodyCapped(post('{"name":"Lina’s café"}'), 100)).toBe(
      '{"name":"Lina’s café"}',
    );
    expect(await readBodyCapped(post(null), 100)).toBe("");
  });

  it("refuses a body that says up front it is too large, without reading it", async () => {
    const request = post("small", { "content-length": "5000000" });
    expect(await readBodyCapped(request, 1000)).toBeNull();
    expect(request.bodyUsed).toBe(false);
  });

  it("stops reading a body that turns out to be too large", async () => {
    const request = new Request("http://localhost/api/csp-report", {
      method: "POST",
      body: streamOf(["a".repeat(600), "b".repeat(600), "c".repeat(600)]),
      duplex: "half",
    } as RequestInit);
    expect(await readBodyCapped(request, 1000)).toBeNull();
  });

  it("counts bytes, not characters", async () => {
    expect(await readBodyCapped(post("é".repeat(6)), 11)).toBeNull();
    expect(await readBodyCapped(post("é".repeat(5)), 11)).toBe("ééééé");
  });
});
