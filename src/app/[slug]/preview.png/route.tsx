import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { LOGO_PATH } from "@/components/brand/logo";
import { SITE } from "@/config/site";
import { getPublicEvent } from "@/features/events/queries";
import type { ThemeId } from "@/features/events/schema";
import { eventState, isHidden } from "@/features/events/state";
import { getServerTranslator } from "@/i18n/config";
import { formatDateParts, formatEventDay, formatEventTime } from "@/lib/dates";
import { THEME_TOKENS, type ThemeTokens } from "@/themes";
import { OgArt } from "@/themes/og-art";
import { OG_DISPLAY_FONT, ogFonts } from "@/themes/og-fonts";

/** The link-preview image's size; the invite's metadata names it (`previewImage`). */
const size = { width: 1200, height: 630 };

/**
 * A hidden or unknown invite gets the plain card, which depends only on the theme: drawn once
 * per theme and kept, so asking for made-up addresses costs no drawing.
 */
const plainCards = new Map<ThemeId, Promise<ArrayBuffer>>();

/** Shared caches may keep a real invite's card for a minute, so a flood of requests draws it once. */
const INVITE_CARD_CACHE = "public, max-age=0, s-maxage=60";
const PLAIN_CARD_CACHE = "public, max-age=3600";

/** Satori can't blur, so translucent "glass" cards get more opaque to keep text readable. */
function ogCard(theme: ThemeTokens): string {
  return theme.surface === "glass" ? theme.card.replace(/[\d.]+\)$/, "0.93)") : theme.card;
}

function titleSize(title: string, scale: number): number {
  const base = title.length <= 16 ? 92 : title.length <= 28 ? 72 : title.length <= 44 ? 58 : 48;
  return Math.round(base * scale);
}

/**
 * The preview card shown when an invite link is pasted into WhatsApp, iMessage,
 * Instagram and others. Uses the event's theme colours, art and display font. Served at
 * `/<slug>/preview.png` and named, with its alt text, by the invite's metadata. A hidden or
 * unknown invite gets the plain Comeby card.
 */
export async function GET(_request: Request, context: RouteContext<"/[slug]/preview.png">) {
  const { slug } = await context.params;
  const t = getServerTranslator();
  const event = await getPublicEvent(slug.toLowerCase());
  const theme = THEME_TOKENS[event?.theme ?? "confetti"];
  const visible = event && !isHidden(event);

  const title = visible ? event.title : SITE.name;
  const when = visible
    ? `${formatEventDay(event.startsAt, event.timezone)} · ${formatEventTime(event.startsAt, event.timezone)}`
    : SITE.tagline;
  const where = visible
    ? event.locationType === "online"
      ? t("eventPage.online")
      : event.locationType === "physical"
        ? event.locationName || event.locationAddress
        : null
    : null;
  const host = visible ? t("eventPage.hostedBy", { name: event.hostName }) : SITE.domain;
  const initial = visible ? event.hostName.trim().charAt(0).toUpperCase() : "C";
  // "Ended" and "closed" depend on the clock, so the image is drawn per request.
  await connection();
  const state = visible ? eventState(event, new Date()) : "live";
  const cancelled = state === "cancelled";
  // The button only invites a tap while answers are open; otherwise it says why not.
  const stateLabel =
    state === "cancelled"
      ? t("og.cancelled")
      : state === "ended"
        ? t("og.ended")
        : state === "closed"
          ? t("og.closed")
          : null;
  const display = OG_DISPLAY_FONT[theme.id];

  const chip = {
    display: "flex",
    alignItems: "center",
    gap: 14,
    alignSelf: "flex-start",
    background: theme.accentSoft,
    color: theme.foreground,
    borderRadius: 999,
    padding: "10px 22px",
    fontSize: 26,
    maxWidth: 640,
  } as const;

  const draw = async (cacheControl: string) =>
    new ImageResponse(
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: theme.ogBackground,
          fontFamily: "Geist",
        }}
      >
        <OgArt theme={theme.id} />
        {theme.id === "clean" && visible ? (
          <div
            style={{
              position: "absolute",
              top: 40,
              right: 48,
              width: 300,
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              color: "#111522",
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 250,
                fontWeight: 600,
                letterSpacing: -16,
                lineHeight: 1,
              }}
            >
              {formatDateParts(event.startsAt, event.timezone).day}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 44,
                fontWeight: 600,
                color: "#224bb2",
                letterSpacing: 3,
              }}
            >
              {formatDateParts(event.startsAt, event.timezone).month.toUpperCase()}
            </div>
            <div style={{ display: "flex", fontSize: 24, color: "#5a6173", letterSpacing: 5 }}>
              {formatDateParts(event.startsAt, event.timezone).weekday.toUpperCase()}
            </div>
          </div>
        ) : null}
        <div
          style={{
            position: "absolute",
            top: 48,
            left: 48,
            bottom: 48,
            width: 760,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            background: ogCard(theme),
            border: `2px solid ${theme.cardBorder}`,
            borderRadius: 44,
            padding: "40px 52px",
            color: theme.foreground,
            boxShadow: "0 30px 60px rgba(10, 10, 40, 0.18)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 52,
                height: 52,
                borderRadius: 999,
                background: theme.accent,
                color: theme.accentForeground,
                fontSize: 26,
                fontWeight: 600,
              }}
            >
              {initial}
            </div>
            <div style={{ display: "flex", fontSize: 28, color: theme.muted }}>{host}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div
              style={{
                display: "flex",
                fontFamily: display.name,
                fontWeight: display.weight,
                fontSize: titleSize(title, theme.displayScale),
                lineHeight: 1.02,
                letterSpacing: theme.displayTracking === "-0.045em" ? -3 : -1.5,
                textDecoration: cancelled ? "line-through" : "none",
              }}
            >
              {title}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={chip}>
                <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none">
                  <rect
                    x="3"
                    y="5"
                    width="18"
                    height="16"
                    rx="3"
                    stroke={theme.accentInk}
                    strokeWidth="2"
                  />
                  <path
                    d="M3 10h18M8 3v4M16 3v4"
                    stroke={theme.accentInk}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                {when}
              </div>
              {where ? (
                <div style={chip}>
                  <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"
                      stroke={theme.accentInk}
                      strokeWidth="2"
                    />
                    <circle cx="12" cy="9.5" r="2.5" stroke={theme.accentInk} strokeWidth="2" />
                  </svg>
                  <span style={{ display: "flex", overflow: "hidden", whiteSpace: "nowrap" }}>
                    {where}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            {!visible ? (
              // No invite to open (missing or under review): the plain Comeby card, no button.
              <div style={{ display: "flex" }} />
            ) : stateLabel ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  background: cancelled ? "#d92d4b" : theme.accentSoft,
                  color: cancelled ? "#ffffff" : theme.foreground,
                  borderRadius: 999,
                  padding: "16px 34px",
                  fontSize: 30,
                  fontWeight: 600,
                }}
              >
                {stateLabel}
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  background: theme.accent,
                  color: theme.accentForeground,
                  borderRadius: 999,
                  padding: "16px 34px",
                  fontSize: 30,
                  fontWeight: 600,
                }}
              >
                {t("og.tapToRsvp")}
                <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M5 12h14M13 6l6 6-6 6"
                    stroke={theme.accentForeground}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            )}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontFamily: "Bricolage Grotesque",
                fontSize: 34,
                letterSpacing: -1.5,
                color: theme.foreground,
              }}
            >
              <svg aria-hidden="true" width="38" height="38" viewBox="0 0 64 64">
                <path
                  d={LOGO_PATH}
                  fill="none"
                  stroke={theme.accentInk}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {SITE.name.toLowerCase()}
            </div>
          </div>
        </div>
      </div>,
      {
        ...size,
        fonts: await ogFonts(),
        headers: { "Cache-Control": cacheControl },
      },
    );

  if (visible) return draw(INVITE_CARD_CACHE);
  let card = plainCards.get(theme.id);
  if (!card) {
    card = draw(PLAIN_CARD_CACHE).then((response) => response.arrayBuffer());
    plainCards.set(theme.id, card);
    card.catch(() => plainCards.delete(theme.id));
  }
  return new Response(await card, {
    headers: { "Content-Type": "image/png", "Cache-Control": PLAIN_CARD_CACHE },
  });
}
