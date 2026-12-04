/**
 * Only allow same-site relative paths as post-login redirects,
 * so `?next=https://evil.example` can't bounce users off-site.
 */
export function safeNext(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  return value;
}
