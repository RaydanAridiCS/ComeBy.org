import { reportClientError } from "@/lib/report-client-error";

/*
 * Runs on every page before React starts. Error boundaries only see errors thrown while
 * rendering; a broken click handler or a rejected promise arrives here instead.
 */
window.addEventListener("error", (event) => {
  // Without an error object there is only "Script error.", which says nothing.
  if (event.error) reportClientError(event.error);
});

window.addEventListener("unhandledrejection", (event) => {
  reportClientError(event.reason);
});
