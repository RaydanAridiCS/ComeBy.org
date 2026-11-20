import type { ThemeId } from "@/features/events/schema";
import { contrastRatio, mix, parseColor, type Rgba, toHex } from "@/lib/color";
import { THEME_TOKENS } from "@/themes";

/*
 * Colours for an email. Every email is light (mail apps handle dark backgrounds badly), so a
 * themed email is Comeby's light frame with the event theme's accent on the bar, the button,
 * the links and the "When / Where" tint. Plain hex only: mail apps don't do CSS variables.
 */

export type EmailPalette = {
  /** The bar above the heading, the button, links and the quote's edge. */
  accent: string;
  /** Text on the accent (the button label). */
  onAccent: string;
  /** Soft tint behind the "When / Where" block. */
  accentSoft: string;
};

/** The fixed parts of every email. */
export const EMAIL_COLORS = {
  background: "#f4f6fb",
  card: "#ffffff",
  text: "#0e1324",
  muted: "#5b6275",
  border: "#e3e7f0",
} as const;

/** Comeby Cobalt: host and account emails, and any email not about one event. */
export const COMEBY_PALETTE: EmailPalette = {
  accent: "#224bb2",
  onAccent: "#ffffff",
  accentSoft: "#eef3ff",
};

const WHITE = parseColor("#ffffff");
const BLACK = parseColor("#000000");
/** White button text on the accent, and the accent as link text on the white card. */
export const EMAIL_MIN_CONTRAST = 4.5;

/** Darkens a colour, a step at a time, until white reads on it. Bright neons become deep tones. */
function darkenForWhite(color: Rgba): Rgba {
  let current = color;
  for (let step = 0; step < 40 && contrastRatio(WHITE, current) < EMAIL_MIN_CONTRAST; step++) {
    current = mix(color, BLACK, (step + 1) * 0.025);
  }
  return current;
}

/** The email colours for an event in `theme`. */
export function emailPalette(theme: ThemeId): EmailPalette {
  const tokens = THEME_TOKENS[theme];
  const base = parseColor(tokens.accent);
  if (tokens.dark) {
    // A neon accent made dark enough for white text loses its look. Dark themes keep their
    // night-sky colour for the bar and the button, with the neon as the button's label.
    return {
      accent: tokens.backgroundSolid,
      onAccent: tokens.accent,
      accentSoft: toHex(mix(base, WHITE, 0.88)),
    };
  }
  const accent = darkenForWhite(base);
  return {
    accent: toHex(accent),
    onAccent: "#ffffff",
    accentSoft: toHex(mix(accent, WHITE, 0.9)),
  };
}
