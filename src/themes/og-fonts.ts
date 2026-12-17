import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ThemeId } from "@/features/events/schema";

// Static TTFs (see src/themes/og-fonts/README.md). Literal paths so the build traces them.
const files = Promise.all([
  readFile(join(process.cwd(), "src/themes/og-fonts/fredoka-700.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/fraunces-600.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/instrument-serif-400.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/unbounded-700.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/geist-500.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/geist-650.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/bricolage-700.ttf")),
]);

/** The heading font of each look in preview images, as `ogFonts` registers it. */
export const OG_DISPLAY_FONT: Record<ThemeId, { name: string; weight: 400 | 600 | 700 }> = {
  confetti: { name: "Fredoka", weight: 700 },
  wild: { name: "Fraunces", weight: 600 },
  sunset: { name: "Instrument Serif", weight: 400 },
  midnight: { name: "Unbounded", weight: 700 },
  clean: { name: "Geist", weight: 600 },
  bloom: { name: "Instrument Serif", weight: 400 },
  cyber: { name: "Unbounded", weight: 700 },
  aura: { name: "Fraunces", weight: 600 },
  oasis: { name: "Fredoka", weight: 700 },
  matcha: { name: "Fraunces", weight: 600 },
};

/** Every font the preview images use, for `ImageResponse`. */
export async function ogFonts() {
  const [fredoka, fraunces, serif, unbounded, geist, geistBold, bricolage] = await files;
  return [
    { name: "Fredoka", data: fredoka, weight: 700 as const, style: "normal" as const },
    { name: "Fraunces", data: fraunces, weight: 600 as const, style: "normal" as const },
    { name: "Instrument Serif", data: serif, weight: 400 as const, style: "normal" as const },
    { name: "Unbounded", data: unbounded, weight: 700 as const, style: "normal" as const },
    { name: "Geist", data: geist, weight: 500 as const, style: "normal" as const },
    { name: "Geist", data: geistBold, weight: 600 as const, style: "normal" as const },
    {
      name: "Bricolage Grotesque",
      data: bricolage,
      weight: 700 as const,
      style: "normal" as const,
    },
  ];
}
