import { SITE } from "@/config/site";

/** A mailto link to Comeby's inbox with the subject and a short prompt filled in. */
export function feedbackHref(subject: string, body: string): string {
  return `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
