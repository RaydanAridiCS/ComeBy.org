import { RESERVED_SLUGS } from "@/config/site";

const DYNAMIC_ROUTES: [pattern: RegExp, route: string][] = [
  [/^\/r\/(?!invalid$).+$/, "/r/[credential]"],
  [/^\/dashboard\/events\/(?!new$)[^/]+/, "/dashboard/events/[id]"],
  [/^\/api\/events\/[^/]+/, "/api/events/[id]"],
  // Password reset links carry their token in the path.
  [/^\/api\/auth\/.+$/, "/api/auth/[...all]"],
  [/^\/uploads\/.+$/, "/uploads/[...key]"],
];

/**
 * The route behind a path: `/lina-turns-30` becomes `/[slug]`. Anything written to a log or
 * sent to the error server goes through here, because an invite's address is the invitation
 * and a `/r/…` link is a guest's credential.
 */
export function routePattern(path: string): string {
  const pathname = (path.split(/[?#]/)[0] ?? "").replace(/\/+$/, "") || "/";
  for (const [pattern, route] of DYNAMIC_ROUTES) {
    if (pattern.test(pathname)) return pathname.replace(pattern, route).slice(0, 200);
  }
  const first = pathname.split("/")[1] ?? "";
  if (pathname === "/" || first === "_next" || RESERVED_SLUGS.has(first)) {
    return pathname.slice(0, 200);
  }
  // Only the parts we ship under an invite are kept; the rest could be anything.
  const below = pathname.slice(first.length + 1);
  return /^\/(calendar\.ics|preview\.png|qr)$/.test(below) ? `/[slug]${below}` : "/[slug]";
}
