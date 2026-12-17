import { COMPARISON_PATHS, checkedOn } from "./comparisons";
import { OCCASION_PATHS } from "./occasions";

/**
 * The only pages search engines may index. Everything else is `noindex`: that is the default in
 * `src/app/layout.tsx`, and `publicPageMetadata` below is the only thing that lifts it, so a new
 * page stays out of search until it is added here on purpose. `sitemap.ts` reads this list too.
 */
export const INDEXABLE_PATHS = [
  "/",
  "/how-it-works",
  "/invites",
  ...OCCASION_PATHS,
  "/compare",
  ...COMPARISON_PATHS,
  "/faq",
  "/privacy",
  "/terms",
] as const;

export type IndexablePath = (typeof INDEXABLE_PATHS)[number];

/**
 * When the words on a page last changed in a way worth reading again (YYYY-MM-DD). The sitemap
 * gives it to search engines, which stop trusting dates that move without a reason: change one
 * only with its page.
 */
const PAGES_WRITTEN = "2026-12-17";
export function lastChanged(path: IndexablePath): string {
  return path.startsWith("/compare") ? checkedOn() : PAGES_WRITTEN;
}

/**
 * Places with nothing for a crawler, or that should not be requested by one: data, private
 * links from emails, and the app behind sign-in. They are `noindex` as well. Invites are not
 * listed: they have to stay readable, or the apps that draw link previews couldn't show them.
 */
export const UNCRAWLABLE = ["/api/", "/r/", "/dashboard/", "/dashboard$"] as const;

/**
 * Crawlers that collect text for training models, rather than for a search result. They may
 * read our public pages, but not invites: those are written for a handful of friends.
 */
export const TRAINING_CRAWLERS = [
  "Amazonbot",
  "Applebot-Extended",
  "Bytespider",
  "CCBot",
  "ClaudeBot",
  "Google-Extended",
  "GPTBot",
  "meta-externalagent",
] as const;

/** What those crawlers need to see a public page as it is, besides the page itself. */
export const PAGE_ASSETS = ["/_next/static/", "/opengraph-image", "/previews/", "/icon"] as const;

const PREVIEW_SIZE = { width: 1200, height: 630, type: "image/png" };

/** The legal pages share the site's own preview image; every other page has one. */
const SITE_PREVIEW: readonly IndexablePath[] = ["/", "/privacy", "/terms"];

/** `/compare/evite` -> `/previews/compare-evite.png` (`src/app/previews/[name]/route.ts`). */
export function previewPath(path: IndexablePath): string {
  if (SITE_PREVIEW.includes(path)) return "/opengraph-image";
  return `/previews/${path.slice(1).replaceAll("/", "-")}.png`;
}

/** The pages with a preview image of their own. */
export const PREVIEWED_PATHS = INDEXABLE_PATHS.filter((path) => !SITE_PREVIEW.includes(path));

/**
 * Everything an indexable page needs in its head: permission to be indexed, a canonical URL and
 * complete Open Graph and Twitter tags. A page that sets `openGraph` replaces its parent's, so
 * the image is named here rather than inherited (on `/` the image file itself takes precedence).
 */
export function publicPageMetadata(page: {
  path: IndexablePath;
  /** The tab title: a string uses the root template; `{ absolute }` doesn't. */
  title: string | { absolute: string };
  shareTitle: string;
  description: string;
  siteName: string;
  /** Alt text for the preview image. */
  imageAlt: string;
}) {
  const image = { url: previewPath(page.path), ...PREVIEW_SIZE, alt: page.imageAlt };
  return {
    title: page.title,
    description: page.description,
    robots: { index: true, follow: true },
    alternates: { canonical: page.path },
    openGraph: {
      type: "website" as const,
      url: page.path,
      siteName: page.siteName,
      title: page.shareTitle,
      description: page.description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image" as const,
      title: page.shareTitle,
      description: page.description,
      images: [image],
    },
  };
}
