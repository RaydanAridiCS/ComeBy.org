import "server-only";

import { env } from "@/env";
import { logger } from "@/lib/logger";

/** A small text file sent with an email, such as a calendar file. */
export type EmailAttachment = { filename: string; content: string; contentType: string };

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, such as `List-Unsubscribe`. */
  headers?: Record<string, string>;
  attachments?: EmailAttachment[];
};

/** Anything that can deliver an email. Pick one with `EMAIL_PROVIDER`. */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/**
 * Prints emails to the server log. Default when nothing is configured. The text is shown only
 * in development: in production it would put private links (sign-in, password reset, a
 * guest's edit link) into the logs.
 */
function createConsoleSender(): EmailSender {
  const showText = process.env.NODE_ENV !== "production";
  return {
    async send(message) {
      logger.info(
        {
          to: "[redacted]",
          subject: message.subject,
          preview: showText ? message.text.slice(0, 500) : undefined,
          attachments: message.attachments?.map((file) => file.filename),
        },
        "📧 Email (console provider, not actually sent)",
      );
    },
  };
}

/** Any SMTP server: Mailpit in development, or a provider such as Amazon SES. */
async function createSmtpSender(): Promise<EmailSender> {
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST ?? "localhost",
    port: env.SMTP_PORT ?? 1025,
    secure: (env.SMTP_PORT ?? 1025) === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? "" } : undefined,
  });
  return {
    async send(message) {
      await transport.sendMail({ from: env.EMAIL_FROM, ...message });
    },
  };
}

/** Resend (https://resend.com), free for 3,000 emails per month. */
async function createResendSender(): Promise<EmailSender> {
  const { Resend } = await import("resend");
  if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend");
  const resend = new Resend(env.RESEND_API_KEY);
  return {
    async send(message) {
      const { attachments, ...rest } = message;
      const { error } = await resend.emails.send({
        from: env.EMAIL_FROM,
        ...rest,
        // Resend reads a string as base64, so send the bytes.
        ...(attachments?.length
          ? {
              attachments: attachments.map((file) => ({
                filename: file.filename,
                content: Buffer.from(file.content, "utf8"),
                contentType: file.contentType,
              })),
            }
          : {}),
      });
      if (error) throw new Error(`Resend failed: ${error.name}: ${error.message}`);
    },
  };
}

let senderPromise: Promise<EmailSender> | undefined;

export function getEmailSender(): Promise<EmailSender> {
  senderPromise ??= (async () => {
    switch (env.EMAIL_PROVIDER) {
      case "smtp":
        return createSmtpSender();
      case "resend":
        return createResendSender();
      default:
        return createConsoleSender();
    }
  })();
  return senderPromise;
}
