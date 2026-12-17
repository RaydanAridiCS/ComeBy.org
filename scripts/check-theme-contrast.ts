/**
 * Checks WCAG 2.2 contrast for the app in light and dark (the colours are read from
 * src/app/globals.css), and for every invite theme and its email palette (dev only).
 * Run with: pnpm run check:contrast
 *
 * Translucent ("glass") cards are composited over the theme's darkest and
 * lightest backdrop colours, so the check covers the worst case.
 */
import { readFileSync } from "node:fs";
import { EMAIL_COLORS, EMAIL_MIN_CONTRAST, emailPalette } from "../src/emails/palette";
import { over, parseColor as parse, type Rgba, contrastRatio as ratio } from "../src/lib/color";
import { THEME_LIST } from "../src/themes";

let failures = 0;

/** sRGB for `oklch(L C H)`; the app colours are written that way. */
function oklch(value: string): Rgba {
  const match = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(value);
  if (!match) throw new Error(`Not a plain oklch colour: ${value}`);
  const [l = 0, c = 0, h = 0] = match.slice(1).map(Number);
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channel = (linear: number) => {
    const clamped = Math.min(1, Math.max(0, linear));
    const srgb = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
    return Math.round(srgb * 255);
  };
  const red = channel(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short);
  const green = channel(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short);
  const blue = channel(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short);
  return parse(`rgb(${red}, ${green}, ${blue})`);
}

/** The custom properties declared in the block that starts with `selector`. */
function tokens(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector}`);
  if (start < 0) throw new Error(`No ${selector} block in globals.css`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name = "", value = ""]) => [name, value]),
  );
}

const css = readFileSync("src/app/globals.css", "utf8").replaceAll("\r\n", "\n");
const light = tokens(css, ":root,\n.invite-page");
const dark = { ...light, ...tokens(css, ':root[data-theme="dark"]') };

/** Text needs 4.5:1; the edge of a control, a focus ring or a dot needs 3:1. */
const APP_PAIRS: [label: string, fg: string, min: number, on: string[]][] = [
  ["text", "foreground", 4.5, ["background", "card", "popover", "muted", "secondary"]],
  ["muted text", "muted-foreground", 4.5, ["background", "card", "popover", "muted"]],
  ["links and brand text", "brand-700", 4.5, ["background", "card", "brand-50", "brand-100"]],
  ["brand text on tints", "brand-800", 4.5, ["brand-50", "brand-100", "card"]],
  ["brand headings on tints", "brand-900", 4.5, ["brand-50", "brand-100", "card"]],
  ["brand body on tints", "brand-950", 4.5, ["brand-50"]],
  ["large brand text, marks", "brand", 4.5, ["background", "card", "brand-50"]],
  ["button text", "primary-foreground", 4.5, ["primary", "primary-hover"]],
  ["button against the page", "primary", 3, ["background", "card"]],
  ["text on cobalt", "block-foreground", 4.5, ["block"]],
  ["muted text on cobalt", "block-muted", 4.5, ["block"]],
  ["text on ink", "ink-foreground", 4.5, ["ink"]],
  ["going", "success-ink", 4.5, ["success-soft"]],
  ["maybe", "warning-ink", 4.5, ["warning-soft"]],
  ["can't go, danger", "danger-ink", 4.5, ["danger-soft"]],
  ["error text", "destructive", 4.5, ["background", "card", "popover"]],
  ["menu item in focus", "accent-foreground", 4.5, ["accent"]],
  ["edge of a field", "input", 3, ["background", "card"]],
  ["focus ring", "ring", 3, ["background", "card"]],
  ["tick on green", "primary-foreground", 3, ["success"]],
];
for (const [mode, palette] of Object.entries({ light, dark })) {
  const color = (name: string): Rgba => {
    let value = palette[name];
    for (let i = 0; value?.startsWith("var("); i++) {
      if (i > 5) throw new Error(`--${name} refers to itself`);
      value = palette[value.slice(6, -1)];
    }
    if (!value) throw new Error(`--${name} is not defined`);
    return oklch(value);
  };
  console.log(`\napp, ${mode}`);
  for (const [label, fg, min, on] of APP_PAIRS) {
    const worst = Math.min(...on.map((name) => ratio(color(fg), color(name))));
    const ok = worst >= min;
    if (!ok) failures++;
    console.log(`  ${ok ? "✓" : "✗"} ${label.padEnd(26)} ${worst.toFixed(2)} (min ${min})`);
  }
}

for (const theme of THEME_LIST) {
  const backdrops = theme.contrastBackdrops.map(parse);
  const cards = backdrops.map((backdrop) => over(parse(theme.card), backdrop));
  const checks: { label: string; fg: string; min: number; on: Rgba[] }[] = [
    { label: "text on card", fg: theme.foreground, min: 4.5, on: cards },
    { label: "muted on card", fg: theme.muted, min: 4.5, on: cards },
    { label: "accent text on card", fg: theme.accentInk, min: 4.5, on: cards },
    {
      label: "accent text on soft chip",
      fg: theme.accentInk,
      min: 4.5,
      on: cards.map((card) => over(parse(theme.accentSoft), card)),
    },
    {
      label: "button text on accent",
      fg: theme.accentForeground,
      min: 4.5,
      on: cards.map((card) => over(parse(theme.accent), card)),
    },
    { label: "accent vs card (UI, 3:1)", fg: theme.accent, min: 3, on: cards },
  ];
  // The theme's email colours (src/emails/palette.ts): always a light email with the accent.
  const email = emailPalette(theme.id);
  const white = [parse(EMAIL_COLORS.card)];
  const soft = [parse(email.accentSoft)];
  checks.push(
    {
      label: "email button text",
      fg: email.onAccent,
      min: EMAIL_MIN_CONTRAST,
      on: [parse(email.accent)],
    },
    { label: "email accent on card", fg: email.accent, min: EMAIL_MIN_CONTRAST, on: white },
    { label: "email text on tint", fg: EMAIL_COLORS.text, min: 4.5, on: soft },
    { label: "email muted on tint", fg: EMAIL_COLORS.muted, min: 4.5, on: soft },
  );
  console.log(`\n${theme.id}`);
  for (const check of checks) {
    const worst = Math.min(...check.on.map((bg) => ratio(over(parse(check.fg), bg), bg)));
    const ok = worst >= check.min;
    if (!ok) failures++;
    console.log(
      `  ${ok ? "✓" : "✗"} ${check.label.padEnd(26)} ${worst.toFixed(2)} (min ${check.min})`,
    );
  }
}
console.log(failures === 0 ? "\nThe app and all themes pass." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
