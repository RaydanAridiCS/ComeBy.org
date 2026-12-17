import { COMPARISON_PATHS } from "./comparisons";

/**
 * The only pages search engines may index. Invites are private (link-only, `noindex`),
 * and the app and auth pages are not content. Both `robots.ts` and `sitemap.ts` read this
 * list so they can never disagree.
 */
export const INDEXABLE_PATHS = [
  "/",
  "/compare",
  ...COMPARISON_PATHS,
  "/privacy",
  "/terms",
] as const;

export type IndexablePath = (typeof INDEXABLE_PATHS)[number];

/** The site's preview image (`src/app/opengraph-image.tsx`), as served. */
const SITE_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, type: "image/png" };

/**
 * Canonical URL and complete Open Graph and Twitter tags for an indexable page, with the
 * site's preview image. A page that sets `openGraph` replaces its parent's, so the image is
 * named here rather than inherited (on `/` the image file itself takes precedence).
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
  const image = { ...SITE_IMAGE, alt: page.imageAlt };
  return {
    title: page.title,
    description: page.description,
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
