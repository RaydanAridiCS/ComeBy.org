import type { MetadataRoute } from "next";
import { INDEXABLE_PATHS, PAGE_ASSETS, TRAINING_CRAWLERS, UNCRAWLABLE } from "@/config/seo";
import { env } from "@/env";

/**
 * Crawling is open and indexing is closed: pages say `noindex` themselves unless they are in
 * `INDEXABLE_PATHS`. Blocking crawlers instead would hide that `noindex` from them, and the
 * styles and images they need to draw a page or a link preview.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: [...UNCRAWLABLE] },
      {
        userAgent: [...TRAINING_CRAWLERS],
        // "$" ends the address, otherwise "/" would allow everything and "/faq" every "/faq…".
        allow: [...INDEXABLE_PATHS.map((path) => `${path}$`), ...PAGE_ASSETS],
        disallow: "/",
      },
    ],
    sitemap: new URL("/sitemap.xml", env.NEXT_PUBLIC_APP_URL).toString(),
  };
}
