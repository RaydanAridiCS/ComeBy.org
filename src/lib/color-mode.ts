/**
 * Light and dark. The app follows the device until the person picks one, and an invite always
 * keeps the look its host chose. The result is `data-theme="dark"` on <html>, which
 * globals.css turns into colours; without it the page is light.
 */
export const COLOR_MODES = ["device", "light", "dark"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

/** The page background in each mode, as in globals.css. */
export const PAGE_COLORS = { light: "#f9fafc", dark: "#0a0e17" } as const;

/** Where the choice is kept, in this browser only. Nothing is stored for "device". */
const STORAGE_KEY = "comeby:appearance";
/** Set on <html> while an invite is open (components/appearance/invite-appearance.tsx). */
const LIGHT_ONLY = "data-light-only";
const CHANGED = "comeby:appearance-changed";

/**
 * Runs in <head> before the first paint, so a dark page never flashes white. It has to stand
 * alone (no imports), and must decide exactly like `applyColorMode`.
 */
export const COLOR_MODE_SCRIPT = `(function(){var m;try{m=localStorage.getItem("${STORAGE_KEY}")}catch(e){}if(m==="dark"||(m!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.dataset.theme="dark"})()`;

export function storedColorMode(): ColorMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "device";
  } catch {
    return "device"; // Storage is blocked: follow the device.
  }
}

export function setColorMode(mode: ColorMode): void {
  try {
    if (mode === "device") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage is blocked: the choice can't be kept, so nothing changes.
  }
  applyColorMode();
  window.dispatchEvent(new Event(CHANGED));
}

/** Puts the right mode on <html>. Safe to call at any time. */
export function applyColorMode(): void {
  const root = document.documentElement;
  const mode = storedColorMode();
  const dark =
    !root.hasAttribute(LIGHT_ONLY) &&
    (mode === "dark" ||
      (mode === "device" && window.matchMedia("(prefers-color-scheme: dark)").matches));
  if (dark) root.dataset.theme = "dark";
  else delete root.dataset.theme;
  // The phone's status bar: src/app/layout.tsx sets these per device mode, a choice overrides.
  if (root.hasAttribute(LIGHT_ONLY)) return;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = dark ? PAGE_COLORS.dark : PAGE_COLORS.light;
  }
}

/** Keeps the whole document light until the returned function is called. */
export function holdLight(): () => void {
  document.documentElement.setAttribute(LIGHT_ONLY, "");
  applyColorMode();
  return () => {
    document.documentElement.removeAttribute(LIGHT_ONLY);
    applyColorMode();
  };
}

/** Calls back when the choice changes here, in another tab, or on the device. */
export function onColorModeChange(callback: () => void): () => void {
  const device = window.matchMedia("(prefers-color-scheme: dark)");
  device.addEventListener("change", callback);
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGED, callback);
  return () => {
    device.removeEventListener("change", callback);
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGED, callback);
  };
}
