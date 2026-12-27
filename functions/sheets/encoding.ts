/**
 * Whether an `Accept-Encoding` header permits `encoding` (matching the token while rejecting an
 * explicit `q=0` / `q=0.0` refusal without misreading fractional weights such as `q=0.8`).
 */
export const acceptsEncoding = (header: string | undefined, encoding: "br" | "gzip"): boolean => {
  if (!header) return false;
  const pattern =
    encoding === "br" ? /\bbr\b(?!\s*;\s*q=0(?:\.0+)?\s*(?:,|$))/i : /\bgzip\b(?!\s*;\s*q=0(?:\.0+)?\s*(?:,|$))/i;
  return pattern.test(header);
};
