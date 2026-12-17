import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { buildCsp, CSP_REPORT_GROUP, CSP_REPORT_PATH, originOf } from "./src/config/csp";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const s3PublicUrl = process.env.S3_PUBLIC_URL ? new URL(process.env.S3_PUBLIC_URL) : null;

// Set CSP_REPORT_ONLY=1 to log violations in the browser console without blocking anything,
// useful when trying a new third-party service before enforcing it.
const cspHeaderName =
  process.env.CSP_REPORT_ONLY === "1"
    ? "Content-Security-Policy-Report-Only"
    : "Content-Security-Policy";

const contentSecurityPolicy = buildCsp({
  isDev: process.env.NODE_ENV === "development",
  umamiOrigin: originOf(process.env.NEXT_PUBLIC_UMAMI_SCRIPT_URL),
  storageOrigin: originOf(process.env.S3_PUBLIC_URL),
});

const securityHeaders = [
  { key: cspHeaderName, value: contentSecurityPolicy },
  { key: "Reporting-Endpoints", value: `${CSP_REPORT_GROUP}="${CSP_REPORT_PATH}"` },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=(), midi=()",
  },
  // No other site can keep a handle on a Comeby window it opened.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

// Responses that carry someone's data: other sites can't load them as a subresource. Pages and
// images stay loadable, because mail apps and link previews embed them.
const privateSources = ["/api/:path*", "/dashboard/:path*", "/admin", "/r/:path*"];

// Files can't carry a `noindex` tag, so these say it in a header: everything private, and the
// images and calendar files that belong to an invite.
const unindexedFiles = [
  ...privateSources,
  "/uploads/:path*",
  "/:slug/:file(calendar\\.ics|qr|preview\\.png)",
];

const appUrl = new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000");

const nextConfig: NextConfig = {
  // Self-contained server output for the Docker image (see Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      // Cover images are up to 5 MB; leave room for multipart overhead.
      bodySizeLimit: "6mb",
    },
  },
  // Link previews in chat apps must see metadata in <head>, so these bots get a blocking render.
  // Next.js's default list plus Telegram, Viber, Pinterest and Snapchat.
  htmlLimitedBots:
    /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot|Viber|Pinterest|Snapchat/i,
  images: {
    remotePatterns: s3PublicUrl
      ? [
          {
            protocol: s3PublicUrl.protocol === "http:" ? "http" : "https",
            hostname: s3PublicUrl.hostname,
          },
        ]
      : [],
    localPatterns: [{ pathname: "/uploads/**" }, { pathname: "/**" }],
  },
  // One address for the site: search engines would index `www.` as a copy, and a session made
  // on one host doesn't exist on the other.
  async redirects() {
    if (appUrl.hostname.startsWith("www.")) return [];
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: `www.${appUrl.hostname.replaceAll(".", "\\.")}` }],
        destination: `${appUrl.origin}/:path*`,
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...privateSources.map((source) => ({
        source,
        headers: [{ key: "Cross-Origin-Resource-Policy", value: "same-origin" }],
      })),
      ...unindexedFiles.map((source) => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      })),
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
