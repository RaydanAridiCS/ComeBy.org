/**
 * Checks WCAG 2.2 contrast for every invite theme and its email palette (dev only).
 * Run with: pnpm run check:contrast
 *
 * Translucent ("glass") cards are composited over the theme's darkest and
 * lightest backdrop colours, so the check covers the worst case.
 */
import { EMAIL_COLORS, EMAIL_MIN_CONTRAST, emailPalette } from "../src/emails/palette";
import { over, parseColor as parse, type Rgba, contrastRatio as ratio } from "../src/lib/color";
import { THEME_LIST } from "../src/themes";

let failures = 0;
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
console.log(failures === 0 ? "\nAll themes pass." : `\n${failures} check(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
