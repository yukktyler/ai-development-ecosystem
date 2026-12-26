import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
const wrangler = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const release = source.match(/releaseId: "([^"]+)"/)?.[1];
const expected = workflow.match(/expected_release="([^"]+)"/)?.[1];
assert.ok(release, "Worker health endpoint must expose a release identity");
assert.ok(expected, "CI deployment verification must define an expected release identity");
assert.equal(expected, release, "CI expected release must match the Worker health endpoint release identity");
assert.equal(wrangler.version_metadata?.binding, "CF_VERSION_METADATA", "Wrangler must expose Cloudflare Worker version metadata");
assert.match(source, /workerVersion:\s*env\.CF_VERSION_METADATA\?\.id\s*\?/u, "Health endpoint must expose the immutable Cloudflare Worker version ID");
assert.match(source, /id:\s*env\.CF_VERSION_METADATA\.id/u, "Health endpoint must return the Worker version ID");
assert.match(source, /tag:\s*env\.CF_VERSION_METADATA\.tag/u, "Health endpoint must return the Worker source tag");
assert.match(workflow, /expected_sha="\\$GITHUB_SHA"/u, "CI must compare the deployed Worker tag with the exact pushed commit");
assert.match(workflow, /workerVersion\?\.tag===process\.argv\[2\]/u, "CI must reject a deployed Worker without the exact source commit tag");
if (/[\u0E00-\u0E7F]/u.test(source + workflow + JSON.stringify(wrangler))) throw new Error("Thai script is prohibited.");
console.log("✓ CI deployment release identity matches the Worker health endpoint.");
