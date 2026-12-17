import type { ThemeId } from "@/features/events/schema";
import { InviteMini } from "./invite-mini";

/**
 * An invite as a poster, with another look behind it: the top of the landing page and the
 * side of the sign-in pages. Decoration, so hidden from screen readers.
 */
export function PosterPair({
  theme,
  behind,
  title,
}: {
  theme: ThemeId;
  behind: ThemeId;
  title?: string;
}) {
  return (
    <div className="relative w-full" aria-hidden="true">
      <InviteMini
        key={`behind-${behind}`}
        theme={behind}
        detailed
        className="absolute! inset-0 translate-x-[9%] translate-y-[3%] rotate-[7deg] rounded-2xl"
      />
      {/* Moves in without fading: it is one of the largest things on the first screen. */}
      <div key={theme} className="animate-settle">
        <InviteMini
          theme={theme}
          title={title}
          detailed
          className="aspect-[9/15] w-full -rotate-2 rounded-2xl"
        />
      </div>
    </div>
  );
}
