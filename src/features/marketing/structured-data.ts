import { SITE } from "@/config/site";

/*
 * JSON-LD for the public pages. The landing page says what the site is, who runs it, and that
 * the app is free; pages below it say where they sit. Invites never get structured data: they
 * are private and `noindex`.
 */

/** Where a page sits, from the home page down to itself. */
export function breadcrumbs(trail: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((step, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: step.name,
      item: step.url,
    })),
  };
}

/** A page of questions that each have one answer. */
export function questionsPage(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

export function landingStructuredData(input: { url: string; appDescription: string }) {
  const url = input.url.replace(/\/$/, "");
  const organization = {
    "@type": "Organization",
    "@id": `${url}/#organization`,
    name: SITE.name,
    url: `${url}/`,
    logo: `${url}/icon-512.png`,
    email: SITE.contactEmail,
    sameAs: [SITE.repositoryUrl],
  };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${url}/#website`,
        name: SITE.name,
        url: `${url}/`,
        description: SITE.description,
        inLanguage: "en",
        publisher: { "@id": organization["@id"] },
      },
      organization,
      {
        "@type": "SoftwareApplication",
        name: SITE.name,
        url: `${url}/`,
        description: input.appDescription,
        applicationCategory: "LifestyleApplication",
        operatingSystem: "Web",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@id": organization["@id"] },
      },
    ],
  };
}

// Written as char codes: as literals, formatters turn them into raw line breaks.
const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

/** `\uXXXX` for a character, so JSON stays valid and the HTML parser never sees it. */
const unicodeEscape = (char: string) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`;

/**
 * JSON for an inline `<script type="application/ld+json">`. `<` is escaped so no value can
 * close the script tag; `>`, `&` and the two line separators are escaped too, for safety in
 * any HTML context.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/[<>&]/g, unicodeEscape)
    .replaceAll(LINE_SEPARATOR, unicodeEscape(LINE_SEPARATOR))
    .replaceAll(PARAGRAPH_SEPARATOR, unicodeEscape(PARAGRAPH_SEPARATOR));
}
