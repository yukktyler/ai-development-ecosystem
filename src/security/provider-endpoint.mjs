/**
 * Syntactic validation for provider/repository URLs before they are stored.
 *
 * Important: this does not resolve DNS and is not an SSRF authorization check.
 * Any future outbound connector must resolve the hostname at connection time,
 * reject every non-public resolved address, and pin the validated address to
 * the actual connection to prevent DNS rebinding.
 */
export function safeProviderEndpoint(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) return null;

  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    const ipLiteral = host.startsWith("[") || host.includes(":") ||
      /^(?:[0-9.]+)$/.test(host);
    const invalidDnsName = host.length > 253 || host.endsWith(".") ||
      !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/.test(host);
    const localOrReservedName =
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".test") ||
      host.endsWith(".invalid") ||
      host.endsWith(".example") ||
      host.endsWith(".onion") ||
      host === "home.arpa" ||
      host.endsWith(".home.arpa");

    if (url.protocol !== "https:" ||
        (url.port !== "" && url.port !== "443") ||
        url.username || url.password || url.search || url.hash ||
        ipLiteral || invalidDnsName || localOrReservedName) {
      return null;
    }

    return url.origin + url.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}
