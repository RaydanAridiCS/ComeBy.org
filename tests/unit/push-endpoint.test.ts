import { describe, expect, it } from "vitest";
import { isKnownPushService } from "@/lib/push-endpoint";

describe("isKnownPushService", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc:def",
    "https://android.googleapis.com/gcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/QGx2abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ])("accepts %s", (endpoint) => {
    expect(isKnownPushService(endpoint)).toBe(true);
  });

  it.each([
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com:8443/fcm/send/abc",
    "https://user:pass@fcm.googleapis.com/fcm/send/abc",
    "https://10.0.0.5/push",
    "https://localhost/push",
    "https://googleapis.com.evil.example/push",
    "https://evilgoogleapis.com/push",
    "not a url",
  ])("refuses %s", (endpoint) => {
    expect(isKnownPushService(endpoint)).toBe(false);
  });
});
