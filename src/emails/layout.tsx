import type { ReactNode } from "react";
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "react-email";
import { getServerTranslator } from "@/i18n/config";
import { absoluteUrl } from "@/lib/share";
import { COMEBY_PALETTE, EMAIL_COLORS as colors, type EmailPalette } from "./palette";

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export const emailStyles = {
  paragraph: { fontSize: "16px", lineHeight: "24px", color: colors.text, margin: "0 0 16px" },
  muted: { fontSize: "13px", lineHeight: "20px", color: colors.muted, margin: "0 0 12px" },
  detailLabel: {
    fontSize: "12px",
    textTransform: "uppercase" as const,
    letterSpacing: "0.06em",
    color: colors.muted,
    fontWeight: 600,
    margin: "0 0 2px",
  },
  detailValue: {
    fontSize: "15px",
    lineHeight: "22px",
    color: colors.text,
    fontWeight: 600,
    margin: "0 0 12px",
  },
};

type EmailLayoutProps = {
  preview: string;
  heading: string;
  children: ReactNode;
  action?: { label: string; href: string };
  footnote?: string;
  /** Adds an "Unsubscribe" link to the footer. Required on every non-transactional email. */
  unsubscribeUrl?: string;
  /** The event theme's colours (`emailPalette`). Host and account emails keep Comeby's. */
  palette?: EmailPalette;
  /** Why this person got the email, when it isn't the usual "activity on comeby.org". */
  footerReason?: string;
};

/** Shared frame for every Comeby email: logo, heading, body, button, footer. */
export function EmailLayout({
  preview,
  heading,
  children,
  action,
  footnote,
  unsubscribeUrl,
  palette = COMEBY_PALETTE,
  footerReason,
}: EmailLayoutProps) {
  const t = getServerTranslator();
  return (
    <Html lang="en">
      <Head>
        {/* Phone mail apps that render HTML at a desktop width otherwise shrink it to a tiny card. */}
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Designed for light mode only: asks mail apps not to invert it on their own. */}
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
        <style>{":root { color-scheme: light; supported-color-schemes: light; }"}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body
        style={{
          backgroundColor: colors.background,
          fontFamily: FONT_STACK,
          margin: 0,
          padding: "32px 0",
        }}
      >
        <Container style={{ maxWidth: "560px", margin: "0 auto", padding: "0 16px" }}>
          <Section style={{ margin: "0 0 20px" }}>
            <Img
              src={absoluteUrl("/icon-192.png")}
              width="36"
              height="36"
              alt=""
              style={{ display: "inline-block", verticalAlign: "middle", borderRadius: "9px" }}
            />
            <span
              style={{
                display: "inline-block",
                verticalAlign: "middle",
                marginLeft: "10px",
                fontSize: "22px",
                fontWeight: 700,
                letterSpacing: "-0.6px",
                color: colors.text,
              }}
            >
              {t("common.appName").toLowerCase()}
            </span>
          </Section>
          <Section
            style={{
              backgroundColor: colors.card,
              borderRadius: "24px",
              border: `1px solid ${colors.border}`,
              overflow: "hidden",
            }}
          >
            <Section style={{ backgroundColor: palette.accent, height: "6px", lineHeight: "6px" }}>
              &nbsp;
            </Section>
            <Section style={{ padding: "32px 28px" }}>
              <Heading
                as="h1"
                style={{
                  fontSize: "24px",
                  lineHeight: "32px",
                  fontWeight: 700,
                  letterSpacing: "-0.3px",
                  color: colors.text,
                  margin: "0 0 16px",
                }}
              >
                {heading}
              </Heading>
              {children}
              {action ? (
                // A pill like the app's buttons, at least 48 px tall to a thumb.
                <Button
                  href={action.href}
                  style={{
                    backgroundColor: palette.accent,
                    color: palette.onAccent,
                    borderRadius: "999px",
                    padding: "14px 28px",
                    fontSize: "15px",
                    lineHeight: "20px",
                    fontWeight: 700,
                    textDecoration: "none",
                    display: "inline-block",
                    marginTop: "8px",
                  }}
                >
                  {action.label}
                </Button>
              ) : null}
              {footnote ? (
                <Text style={{ ...emailStyles.muted, margin: "20px 0 0" }}>{footnote}</Text>
              ) : null}
            </Section>
          </Section>
          <Hr style={{ borderColor: colors.border, margin: "28px 0 14px" }} />
          <Text style={{ ...emailStyles.muted, textAlign: "center" }}>
            {footerReason ?? t("emails.footer")}
          </Text>
          {unsubscribeUrl ? (
            // A tall line, so the link is easy to hit even where padding is ignored.
            <Text
              style={{
                ...emailStyles.muted,
                textAlign: "center",
                lineHeight: "44px",
                margin: "0",
              }}
            >
              <Link
                href={unsubscribeUrl}
                style={{ color: colors.muted, textDecoration: "underline", padding: "12px 8px" }}
              >
                {t("emails.unsubscribe")}
              </Link>
            </Text>
          ) : null}
        </Container>
      </Body>
    </Html>
  );
}

/*
 * The palette is passed as a prop, not through React context: these modules are part of the
 * server graph, where `createContext` isn't allowed.
 */

/** "When / Where" block used by RSVP, update, reminder and nudge emails. */
export function EventDetails({
  when,
  where,
  palette = COMEBY_PALETTE,
}: {
  when: string;
  where: string | null;
  palette?: EmailPalette;
}) {
  const t = getServerTranslator();
  return (
    <Section
      style={{
        margin: "0 0 20px",
        padding: "16px 18px 4px",
        backgroundColor: palette.accentSoft,
        borderRadius: "16px",
      }}
    >
      <Text style={emailStyles.detailLabel}>{t("emails.when")}</Text>
      <Text style={emailStyles.detailValue}>{when}</Text>
      {where ? (
        <>
          <Text style={emailStyles.detailLabel}>{t("emails.where")}</Text>
          <Text style={emailStyles.detailValue}>{where}</Text>
        </>
      ) : null}
    </Section>
  );
}

/** A quoted message (the guest's, or the host's when cancelling), edged in the accent. */
export function Quote({
  children,
  palette = COMEBY_PALETTE,
}: {
  children: ReactNode;
  palette?: EmailPalette;
}) {
  return (
    <Text
      style={{
        fontSize: "15px",
        lineHeight: "22px",
        color: colors.text,
        margin: "0 0 16px",
        padding: "12px 16px",
        background: colors.background,
        borderLeft: `3px solid ${palette.accent}`,
        borderRadius: "12px",
      }}
    >
      {children}
    </Text>
  );
}
