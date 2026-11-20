/*
 * The page a host sees when a page can't load because there's no connection. It is built
 * into the service worker, so it needs no cache and no network: inline styles, the mark as
 * inline SVG, no scripts, no fonts. Its words come from the `offline` namespace of the
 * message catalogue at build time (esbuild keeps only that part of the JSON).
 */
import { offline } from "../i18n/messages/en.json";

// Keep in sync with LOGO_PATH in src/components/brand/logo.tsx.
const LOGO_PATH = "M37.83 13.62 A18.5 18.5 0 0 0 20.1 45.58 L28 51.74 L50.96 18.98";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** The offline page; "Try again" loads `url` (the page that failed) once more. */
export function offlinePageHtml(url: string): string {
  const retry = escapeHtml(url);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#224bb2">
<meta name="color-scheme" content="light">
<title>${escapeHtml(offline.title)} · Comeby</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html { color-scheme: light; }
  body {
    margin: 0; min-height: 100vh; min-height: 100dvh;
    display: flex; align-items: center; justify-content: center;
    padding: calc(24px + env(safe-area-inset-top)) calc(20px + env(safe-area-inset-right))
      calc(24px + env(safe-area-inset-bottom)) calc(20px + env(safe-area-inset-left));
    background: radial-gradient(80% 40% at 50% 0%, #eef3ff, transparent 70%), #f7f8fb;
    color: #0e1324;
    font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  }
  .skip { position: absolute; left: 12px; top: -60px; padding: 10px 14px; border-radius: 12px;
    background: #fff; color: #224bb2; font-weight: 600; text-decoration: none; }
  .skip:focus { top: calc(12px + env(safe-area-inset-top)); }
  main { width: 100%; max-width: 380px; padding: 32px 24px; text-align: center; outline: none;
    background: #fff; border: 1px solid #e3e7f0; border-radius: 28px;
    box-shadow: 0 1px 2px rgb(14 19 36 / 0.04), 0 16px 40px -20px rgb(34 75 178 / 0.35); }
  .tile { width: 56px; height: 56px; margin: 0 auto 20px; border-radius: 28%;
    display: flex; align-items: center; justify-content: center;
    background: linear-gradient(135deg, #426ed2, #224bb2 50%, #102d78); }
  h1 { margin: 0 0 8px; font-size: 24px; line-height: 1.25; letter-spacing: -0.02em; }
  p { margin: 0 0 24px; color: #5b6275; }
  a.button { display: inline-flex; align-items: center; justify-content: center; min-height: 48px;
    padding: 0 28px; border-radius: 999px; background: #224bb2; color: #fff; font-weight: 700;
    text-decoration: none; }
  a:focus-visible { outline: 3px solid #224bb2; outline-offset: 3px; }
</style>
</head>
<body>
<a class="skip" href="#main">${escapeHtml(offline.skip)}</a>
<main id="main" tabindex="-1">
  <div class="tile" aria-hidden="true">
    <svg viewBox="0 0 64 64" width="38" height="38"><path d="${LOGO_PATH}" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg>
  </div>
  <h1>${escapeHtml(offline.title)}</h1>
  <p>${escapeHtml(offline.body)}</p>
  <a class="button" href="${retry}">${escapeHtml(offline.retry)}</a>
</main>
</body>
</html>`;
}
