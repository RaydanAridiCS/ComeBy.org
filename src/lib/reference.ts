/** Letters and digits nobody mixes up when reading a code aloud (no 0/O, 1/I/L, 5/S, 2/Z). */
const ALPHABET = "346789ABCDEFGHJKMNPQRTUVWXY";

/**
 * A short code for one error, shown to the person who hit it and written to the log and the
 * error report, so "it broke, the code was K7F4QX" leads straight to what happened.
 */
export function createReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}
