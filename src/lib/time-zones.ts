let names: string[] | undefined;

/**
 * Every time zone the server knows, for the event form's list. The server hands it to the form
 * rather than each side asking its own engine: engines name some zones differently (Safari says
 * "Asia/Kolkata" where Node says "Asia/Calcutta"), and a different list makes React throw the
 * server's form away and draw it again, losing anything typed in the meantime. A browser zone
 * missing from this list still shows: the form adds the zone it is set to.
 */
export function timeZoneNames(): string[] {
  if (!names) {
    try {
      names = Intl.supportedValuesOf("timeZone");
    } catch {
      names = ["UTC"];
    }
  }
  return names;
}
