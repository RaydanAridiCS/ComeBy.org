import { ImageResponse } from "next/og";
import { LOGO_PATH } from "@/components/brand/logo";
import { SITE } from "@/config/site";
import type { ThemeId } from "@/features/events/schema";
import { getServerTranslator } from "@/i18n/config";
import { THEME_TOKENS, type ThemeTokens } from "@/themes";
import { OG_DISPLAY_FONT, ogFonts } from "@/themes/og-fonts";

export const PREVIEW_CARD = { width: 1200, height: 630 };

const titleSize = (title: string) => (title.length <= 22 ? 74 : title.length <= 42 ? 66 : 54);

/** The cards overlap, so a translucent one is made opaque or the text behind shows through. */
function solidCard(theme: ThemeTokens): string {
  return theme.card.replace(/^rgba\((.+),\s*[\d.]+\)$/, "rgb($1)");
}

type Sample = { theme: ThemeTokens; title: string; when: string; cta: string };

function SampleInvite({
  theme,
  title,
  when,
  cta,
  style,
}: Sample & { style: Record<string, string | number> }) {
  const font = OG_DISPLAY_FONT[theme.id];
  return (
    <div
      style={{
        position: "absolute",
        width: 290,
        display: "flex",
        flexDirection: "column",
        borderRadius: 28,
        overflow: "hidden",
        background: solidCard(theme),
        boxShadow: "0 30px 60px -20px rgba(6, 18, 60, 0.55)",
        ...style,
      }}
    >
      <div style={{ display: "flex", height: 130, background: theme.ogBackground }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "22px 24px 26px" }}>
        <div
          style={{
            display: "flex",
            fontFamily: font.name,
            fontWeight: font.weight,
            fontSize: Math.round(34 * theme.displayScale),
            lineHeight: 1.05,
            color: theme.foreground,
          }}
        >
          {title}
        </div>
        <div style={{ display: "flex", fontSize: 19, color: theme.muted }}>{when}</div>
        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            marginTop: 8,
            padding: "10px 20px",
            borderRadius: 999,
            background: theme.accent,
            color: theme.accentForeground,
            fontSize: 19,
          }}
        >
          {cta}
        </div>
      </div>
    </div>
  );
}

/**
 * The preview image of a public page, as a PNG: what it's about, and three sample invites (the
 * last look is in front). Drawn once and cached, since nothing in it changes between requests.
 */
export async function previewCard(
  title: string,
  looks: readonly [ThemeId, ThemeId, ThemeId],
): Promise<ArrayBuffer> {
  "use cache";
  const t = getServerTranslator();
  const [left, right, front] = looks.map((id) => ({
    theme: THEME_TOKENS[id],
    title: t(`themes.${id}.sampleTitle`),
    when: t("og.sampleWhen"),
    cta: t("og.tapToRsvp"),
  })) as [Sample, Sample, Sample];

  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        fontFamily: "Geist",
        background: "#224bb2",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 72,
          left: 72,
          width: 560,
          display: "flex",
          flexDirection: "column",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              display: "flex",
              width: 72,
              height: 72,
              borderRadius: 20,
              background: "#ffffff",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="50" height="50" viewBox="0 0 64 64" aria-hidden="true">
              <path
                d={LOGO_PATH}
                fill="none"
                stroke="#224bb2"
                strokeWidth="10"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "Bricolage Grotesque",
              fontSize: 54,
              letterSpacing: -1.5,
            }}
          >
            {SITE.name.toLowerCase()}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 56,
            fontFamily: "Bricolage Grotesque",
            fontSize: titleSize(title),
            lineHeight: 1.04,
            letterSpacing: -2,
          }}
        >
          {title}
        </div>
        <div
          style={{ display: "flex", marginTop: 32, fontSize: 26, color: "rgba(255,255,255,0.82)" }}
        >
          {SITE.domain} · {t("landing.heroTrustFree")} · {t("landing.heroTrustOpen")}
        </div>
      </div>

      <SampleInvite {...left} style={{ left: 640, top: 170, transform: "rotate(-9deg)" }} />
      <SampleInvite {...right} style={{ left: 895, top: 236, transform: "rotate(7deg)" }} />
      <SampleInvite {...front} style={{ left: 760, top: 96 }} />
    </div>,
    { ...PREVIEW_CARD, fonts: await ogFonts() },
  );
  return image.arrayBuffer();
}
