import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { LOGO_PATH } from "@/components/brand/logo";
import { SITE } from "@/config/site";
import { getServerTranslator } from "@/i18n/config";
import { THEME_TOKENS, type ThemeTokens } from "@/themes";

/*
 * The preview card for the landing page (and /privacy and /terms, which don't have their
 * own): Comeby Cobalt, the logo, the tagline, and three sample invites in different themes.
 * Built at build time; it reads no request data.
 */

export const alt = getServerTranslator()("og.landingAlt");
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Static TTFs (see src/themes/og-fonts/README.md). Literal paths so the build traces them.
const fonts = Promise.all([
  readFile(join(process.cwd(), "src/themes/og-fonts/bricolage-700.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/geist-500.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/fredoka-700.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/fraunces-600.ttf")),
  readFile(join(process.cwd(), "src/themes/og-fonts/unbounded-700.ttf")),
]);

/** Satori can't blur, so a translucent "glass" card is made nearly opaque. */
function solidCard(theme: ThemeTokens): string {
  return theme.surface === "glass" ? theme.card.replace(/[\d.]+\)$/, "0.95)") : theme.card;
}

function SampleInvite({
  theme,
  title,
  font,
  when,
  cta,
  style,
}: {
  theme: ThemeTokens;
  title: string;
  font: string;
  when: string;
  cta: string;
  style: Record<string, string | number>;
}) {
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
            fontFamily: font,
            fontSize: 34,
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
 * The PNG, drawn once and cached: nothing in it changes between requests, so crawlers get the
 * stored bytes instead of a fresh render each time.
 */
async function renderPng(): Promise<ArrayBuffer> {
  "use cache";
  const t = getServerTranslator();
  const [bricolage, geist, fredoka, fraunces, unbounded] = await fonts;
  const when = t("og.sampleWhen");
  const cta = t("og.tapToRsvp");

  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        fontFamily: "Geist",
        background:
          "radial-gradient(circle at 85% 10%, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 45%), linear-gradient(135deg, #426ed2 0%, #224bb2 48%, #102d78 100%)",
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
            style={{ display: "flex", fontFamily: "Bricolage", fontSize: 54, letterSpacing: -1.5 }}
          >
            {SITE.name.toLowerCase()}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 56,
            fontFamily: "Bricolage",
            fontSize: 66,
            lineHeight: 1.04,
            letterSpacing: -2,
          }}
        >
          {SITE.tagline}
        </div>
        <div
          style={{ display: "flex", marginTop: 32, fontSize: 26, color: "rgba(255,255,255,0.82)" }}
        >
          {SITE.domain} · {t("landing.heroTrustFree")} · {t("landing.heroTrustOpen")}
        </div>
      </div>

      <SampleInvite
        theme={THEME_TOKENS.wild}
        title={t("og.sampleHike")}
        font="Fraunces"
        when={when}
        cta={cta}
        style={{ left: 640, top: 170, transform: "rotate(-9deg)" }}
      />
      <SampleInvite
        theme={THEME_TOKENS.midnight}
        title={t("og.sampleGameNight")}
        font="Unbounded"
        when={when}
        cta={cta}
        style={{ left: 895, top: 236, transform: "rotate(7deg)" }}
      />
      <SampleInvite
        theme={THEME_TOKENS.confetti}
        title={t("og.sampleBirthday")}
        font="Fredoka"
        when={when}
        cta={cta}
        style={{ left: 760, top: 96 }}
      />
    </div>,
    {
      ...size,
      fonts: [
        { name: "Bricolage", data: bricolage, weight: 700, style: "normal" },
        { name: "Geist", data: geist, weight: 500, style: "normal" },
        { name: "Fredoka", data: fredoka, weight: 700, style: "normal" },
        { name: "Fraunces", data: fraunces, weight: 600, style: "normal" },
        { name: "Unbounded", data: unbounded, weight: 700, style: "normal" },
      ],
    },
  );
  return image.arrayBuffer();
}

export default async function Image() {
  return new Response(await renderPng(), { headers: { "Content-Type": contentType } });
}
