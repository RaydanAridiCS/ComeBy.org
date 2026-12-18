/**
 * The push services browsers actually use: Chrome and most others (Google), Firefox (Mozilla),
 * Safari (Apple) and Edge (Microsoft). The server sends a request to whatever endpoint a host
 * saved, so anything else, such as an address inside our own network, is refused.
 */
const PUSH_SERVICE_DOMAINS = [
  "googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

export function isKnownPushService(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port !== "" || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_SERVICE_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}
