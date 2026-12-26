import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync("src/index.ts", "utf8");
const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
const release = source.match(/releaseId: "([^"]+)"/)?.[1];
const expected = workflow.match(/expected_release="([^"]+)"/)?.[1];
assert.ok(release, "Worker health endpoint must expose a release identity");
assert.ok(expected, "CI deployment verification must define an expected release identity");
assert.equal(expected, release, "CI expected release must match the Worker health endpoint release identity");
if (/[\\u0E00-\\u0E7F]/u.test(source + workflow)) throw new Error("Thai script is prohibited.");
console.log("✓ CI deployment release identity matches the Worker health endpoint.");
