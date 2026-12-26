import { readdir, readFile, lstat } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const ignoredDirectories = new Set([".git", "node_modules", ".wrangler", "coverage", "dist"]);
const forbiddenScript = new RegExp(
  "[" + String.fromCodePoint(0x0e00) + "-" + String.fromCodePoint(0x0e7f) + "]",
  "u"
);
const violations = [];

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    const relative = path.relative(root, absolute).split(path.sep).join("/");
    if (forbiddenScript.test(entry.name)) violations.push(relative + " (filename)");
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) await walk(absolute);
      continue;
    }
    if (!entry.isFile()) continue;
    let bytes;
    try {
      bytes = await readFile(absolute);
    } catch {
      violations.push(relative + " (unreadable)");
      continue;
    }
    if (bytes.includes(0)) continue;
    let source;
    try {
      source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      continue;
    }
    if (forbiddenScript.test(source)) violations.push(relative);
  }
}

await walk(root);
if (violations.length) {
  console.error("Forbidden language-script content found:");
  for (const file of violations) console.error(" - " + file);
  process.exitCode = 1;
} else {
  console.log("✓ Repository-wide prohibited-script scan passed.");
}
