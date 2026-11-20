/*
 * Which way a host-area navigation moves (see PageTransition and the nav-* view-transition CSS
 * in globals.css). Direction comes from where the two pages sit in the host area, not from
 * history. The pages form a small tree: the event list is the top; an event, a new event and
 * settings sit under it; editing an event sits under that event. Going down the tree slides
 * forward, going up slides back, and anything else (sideways, or leaving the host area) keeps
 * the plain fade.
 *
 * The browser's own Back and Forward buttons carry no transition type (Next.js gives them none),
 * so they get the fade too.
 */

/** Link `transitionTypes` / `router.push` option for going one level deeper. */
export const NAV_FORWARD: string[] = ["nav-forward"];
/** Link `transitionTypes` / `router.push` option for going back up. */
export const NAV_BACK: string[] = ["nav-back"];

const LIST = "/dashboard";

function pathOf(href: string): string {
  const [path = ""] = href.split(/[?#]/);
  return path.replace(/\/+$/, "") || "/";
}

/** The page one level up, or null for the list and for pages outside the host area. */
export function hostParent(href: string): string | null {
  const path = pathOf(href);
  if (!path.startsWith(`${LIST}/`)) return null;
  const parts = path.slice(LIST.length + 1).split("/");
  // /dashboard/events/<id>/edit sits under its event; everything else sits under the list.
  if (parts[0] === "events" && parts.length > 2) return `${LIST}/events/${parts[1]}`;
  return LIST;
}

function isBelow(href: string, ancestor: string): boolean {
  for (let parent = hostParent(href); parent; parent = hostParent(parent)) {
    if (parent === ancestor) return true;
  }
  return false;
}

/** The transition types for going from `from` to `to`, or undefined for the plain fade. */
export function navTransitionTypes(from: string, to: string): string[] | undefined {
  const start = pathOf(from);
  const end = pathOf(to);
  if (isBelow(end, start)) return NAV_FORWARD;
  if (isBelow(start, end)) return NAV_BACK;
  return undefined;
}
