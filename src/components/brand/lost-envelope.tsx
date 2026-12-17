import { cn } from "@/lib/utils";

/** For "not found" and error states: a plain envelope with a symbol where the seal goes. */
export function LostEnvelope({
  mark = "?",
  className,
}: {
  /** The symbol on the envelope's seal. */
  mark?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 248 176" className={cn("w-52", className)} aria-hidden="true">
      <g transform="rotate(-6 124 88)">
        <rect x="16" y="20" width="216" height="136" rx="14" fill="var(--block)" />
        <path
          d="M20 28 L124 104 L228 28"
          fill="none"
          stroke="var(--background)"
          strokeWidth="5"
          strokeLinejoin="round"
        />
        <circle cx="124" cy="98" r="30" fill="var(--background)" />
        <text
          x="124"
          y="112"
          textAnchor="middle"
          fontSize="40"
          fontWeight="800"
          fill="var(--foreground)"
          fontFamily="var(--font-bricolage), var(--font-geist-sans), sans-serif"
        >
          {mark}
        </text>
      </g>
    </svg>
  );
}
