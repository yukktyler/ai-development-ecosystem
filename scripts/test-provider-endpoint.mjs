import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { safeProviderEndpoint } from "../src/security/provider-endpoint.mjs";

const accepted = [
  ["https://api.openai.com/v1", "https://api.openai.com/v1"],
  ["https://api.example-provider.net/", "https://api.example-provider.net"],
  ["https://api.example-provider.net:443/v1/", "https://api.example-provider.net/v1"]
];
for (const [input, expected] of accepted) {
  assert.equal(safeProviderEndpoint(input), expected, `Expected public HTTPS URL to pass: ${input}`);
}

const rejected = [
  null, undefined, "", 42, "x".repeat(513),
  "http://api.example.com",
  "https://api.example.com:8443",
  "https://user:password@api.example.com",
  "https://api.example.com/path?token=secret",
  "https://api.example.com/path#fragment",
  "https://localhost",
  "https://service.localhost",
  "https://router.local",
  "https://metadata.google.internal",
  "https://service.test",
  "https://service.invalid",
  "https://service.example",
  "https://hidden.onion",
  "https://home.arpa",
  "https://127.0.0.1",
  "https://127.1",
  "https://2130706433",
  "https://0x7f000001",
  "https://10.0.0.8",
  "https://192.168.1.1",
  "https://169.254.169.254",
  "https://[::1]",
  "https://[::ffff:127.0.0.1]",
  "https://bad_host.example.com",
  "https://example.com."
];
for (const input of rejected) {
  assert.equal(safeProviderEndpoint(input), null, `Expected unsafe or malformed URL to fail: ${String(input)}`);
}

// The current Worker must not perform outbound provider requests. URL syntax
// checks alone cannot protect against DNS rebinding at connection time.
const worker = readFileSync("src/index.ts", "utf8");
const providerAdapters = [
  readFileSync("src/ai/provider-adapter-contract.mjs", "utf8"),
  readFileSync("src/ai/workers-ai-adapter.ts", "utf8")
].join("\n");
if (/\bfetch\s*\(/.test(providerAdapters)) {
  throw new Error("Provider adapters must remain non-networking until DNS pinning and SSRF controls are implemented.");
}
if (!worker.includes("safeProviderEndpoint(body.apiBaseUrl)")) {
  throw new Error("Provider credential endpoint must use the shared URL validator.");
}

console.log("PASS provider endpoint URL validation; outbound custom-endpoint calls remain disabled pending DNS pinning.");
