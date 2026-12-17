import { useCallback, useRef, useState } from "react";

/** How long a submit waits for a check that is still running. */
const WAIT_MS = 10_000;

/**
 * The bot check's token, for forms that show `<Turnstile {...turnstile.widget} />`.
 *
 * Cloudflare accepts a token once. `take()` hands it out and starts a new check straight away,
 * so a second attempt (a corrected email, a changed answer) has a token of its own. When the
 * check hasn't finished yet, `take()` waits for it instead of sending a form that will be refused.
 */
export function useTurnstile(siteKey: string | undefined) {
  const [round, setRound] = useState(0);
  const token = useRef<string | null>(null);
  const waiting = useRef<((token: string | null) => void) | null>(null);

  const onToken = useCallback((next: string | null) => {
    if (next && waiting.current) {
      waiting.current(next);
      waiting.current = null;
      setRound((current) => current + 1);
      return;
    }
    token.current = next;
  }, []);

  const take = useCallback(async (): Promise<string | null> => {
    if (!siteKey) return null;
    const ready = token.current;
    if (ready) {
      token.current = null;
      setRound((current) => current + 1);
      return ready;
    }
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        waiting.current = null;
        resolve(null);
      }, WAIT_MS);
      waiting.current = (next) => {
        window.clearTimeout(timer);
        resolve(next);
      };
    });
  }, [siteKey]);

  return { take, widget: { siteKey, onToken, round } };
}
