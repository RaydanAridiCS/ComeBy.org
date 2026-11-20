import type { MetadataRoute } from "next";
import { SITE } from "@/config/site";
import { getServerTranslator } from "@/i18n/config";

/**
 * Lets hosts add Comeby to their home screen (needed for push on iPhone). The screenshots in
 * /public/screenshots are phone captures (390 x 844 at 2x) of a seeded test app; Android shows
 * them in its install dialog. See docs/development.md, "Installable app".
 */
export default function manifest(): MetadataRoute.Manifest {
  const t = getServerTranslator();
  return {
    // Stable identity: the start page can change later without the app counting as a new one.
    id: "/dashboard",
    name: SITE.name,
    short_name: SITE.name,
    description: SITE.description,
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f8fb",
    theme_color: "#224bb2",
    categories: ["social", "lifestyle", "productivity"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: t("nav.newEvent"),
        url: "/dashboard/events/new",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: t("nav.myEvents"),
        url: "/dashboard",
        icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
    screenshots: [
      {
        src: "/screenshots/event-page.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: t("install.screenshotEvent"),
      },
      {
        src: "/screenshots/invite.png",
        sizes: "780x1688",
        type: "image/png",
        form_factor: "narrow",
        label: t("install.screenshotInvite"),
      },
    ],
  };
}
