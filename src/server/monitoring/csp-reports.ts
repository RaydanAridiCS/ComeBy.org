import { z } from "zod";
import { routePattern } from "@/lib/route-pattern";

export type CspViolation = { directive: string; blocked: string; route: string };

/** The older `report-uri` format (Firefox, Safari), and the Reporting API one (Chrome). */
const legacySchema = z.object({
  "csp-report": z.object({
    "document-uri": z.string().optional(),
    "effective-directive": z.string().optional(),
    "violated-directive": z.string().optional(),
    "blocked-uri": z.string().optional(),
    "source-file": z.string().optional(),
  }),
});
const modernSchema = z.array(
  z.object({
    type: z.string(),
    body: z
      .object({
        documentURL: z.string().optional(),
        effectiveDirective: z.string().optional(),
        blockedURL: z.string().optional(),
        sourceFile: z.string().nullish(),
      })
      .optional(),
  }),
);

const MAX_PER_REQUEST = 5;

/** Only the origin of what was blocked: the rest of an address can carry personal data. */
function blockedOrigin(blocked: string): string | null {
  if (/^(inline|eval|wasm-eval|data|blob|self)$/.test(blocked)) return blocked;
  try {
    const url = new URL(blocked);
    return /^https?:$/.test(url.protocol) ? url.origin : null;
  } catch {
    return null;
  }
}

/**
 * Reads a report body in either format. Violations caused by browser extensions are dropped:
 * they are most of what browsers send, and nothing we could fix.
 */
export function parseCspReports(raw: string): CspViolation[] {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return [];
  }
  const legacy = legacySchema.safeParse(json);
  const modern = modernSchema.safeParse(json);
  const found = legacy.success
    ? [
        {
          page: legacy.data["csp-report"]["document-uri"],
          directive:
            legacy.data["csp-report"]["effective-directive"] ??
            legacy.data["csp-report"]["violated-directive"],
          blocked: legacy.data["csp-report"]["blocked-uri"],
          source: legacy.data["csp-report"]["source-file"],
        },
      ]
    : modern.success
      ? modern.data
          .filter((report) => report.type === "csp-violation")
          .map(({ body }) => ({
            page: body?.documentURL,
            directive: body?.effectiveDirective,
            blocked: body?.blockedURL,
            source: body?.sourceFile,
          }))
      : [];

  const violations: CspViolation[] = [];
  for (const { page, directive, blocked, source } of found.slice(0, MAX_PER_REQUEST)) {
    const name = directive?.split(" ")[0] ?? "";
    const origin = blocked ? blockedOrigin(blocked) : null;
    if (!origin || !/^[a-z-]{3,40}$/.test(name)) continue;
    if (source && !/^https?:/.test(source)) continue;
    let route = "unknown";
    try {
      route = routePattern(new URL(page ?? "").pathname);
    } catch {
      // Keep "unknown": the violation is still worth knowing about.
    }
    violations.push({ directive: name, blocked: origin, route });
  }
  return violations;
}
