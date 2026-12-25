import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const source = readFileSync("public/i18n.js", "utf8");
const html = readFileSync("public/index.html", "utf8");
const app = readFileSync("public/app.js", "utf8");
const dictionaryStart = source.indexOf("const dictionaries = {");
const supportedStart = source.indexOf("  const supported = new Set", dictionaryStart);
if (dictionaryStart < 0 || supportedStart < 0) {
  throw new Error("Could not locate localization dictionaries or supported locale declaration.");
}

const dictionaryText = source.slice(dictionaryStart, supportedStart);
const dictionaries = new Map([["en", new Map()]]);
const localeBlocks = [...dictionaryText.matchAll(/(?:^|\n)    ([a-z]{2}): \{\n([\s\S]*?)\n    \}/g)];

for (const block of localeBlocks) {
  const locale = block[1];
  const entries = new Map();
  const duplicates = [];
  for (const match of block[2].matchAll(/"((?:[^"\\]|\\.)+)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) {
    const key = match[1];
    const value = match[2];
    if (entries.has(key)) duplicates.push(key);
    entries.set(key, value);
    if (!value.trim()) throw new Error("Empty " + locale + " translation for \"" + key + "\".");
  }
  if (duplicates.length) {
    throw new Error("Duplicate " + locale + " translation keys: " + [...new Set(duplicates)].join(", "));
  }
  dictionaries.set(locale, entries);
}

const supportedMatch = source.match(/const supported = new Set\(\[([^\]]*)\]\)/);
if (!supportedMatch) throw new Error("Could not locate supported locale list.");
const supported = [...supportedMatch[1].matchAll(/"([a-z]{2})"/g)].map(match => match[1]);
const selectorMatchForPolicy = html.match(/<select id="language-select"[^>]*>([\s\S]*?)<\/select>/);
const selectorContainsThaiCode = /<option\b[^>]*\bvalue=["']th(?:-[A-Z]{2})?["']/i.test(selectorMatchForPolicy?.[1] || "");
const selectorContainsThaiLabel = /<option\b[^>]*>[^<]*[\u0E00-\u0E7F][^<]*<\/option>/i.test(selectorMatchForPolicy?.[1] || "");
const containsThaiScript = /[\u0E00-\u0E7F]/.test(source + html + app);
if (supported.some(code => code === "th") || dictionaries.has("th") ||
    selectorContainsThaiCode || selectorContainsThaiLabel || containsThaiScript) {
  throw new Error("Thai language and Thai-script content are explicitly prohibited in this project.");
}

const declared = [...dictionaries.keys()];
if (supported.length !== declared.length || supported.some(code => !dictionaries.has(code))) {
  throw new Error("Supported locales [" + supported.join(", ") + "] do not match dictionaries [" + declared.join(", ") + "].");
}

const selectorMatch = html.match(/<select id="language-select"[^>]*>([\s\S]*?)<\/select>/);
if (!selectorMatch) throw new Error("Global language selector #language-select is missing.");
const htmlLocales = [...selectorMatch[1].matchAll(/<option value="([a-z]{2})">/g)].map(match => match[1]);
if (htmlLocales.length !== supported.length || supported.some(code => !htmlLocales.includes(code))) {
  throw new Error("Global language selector options do not exactly match supported locales.");
}

const reference = dictionaries.get("km");
for (const code of supported.filter(code => code !== "en" && code !== "km")) {
  const missing = [...reference.keys()].filter(key => !dictionaries.get(code).has(key));
  const extra = [...dictionaries.get(code).keys()].filter(key => !reference.has(key));
  if (missing.length || extra.length) {
    throw new Error(code + " key parity failed against km: " + missing.length + " missing, " + extra.length + " extra.");
  }
}

// Audit every static HTML text node and translatable accessibility/placeholder attribute.
const normalize = value => value.replace(/\s+/g, " ").trim();
const visibleText = [...html.matchAll(/>([^<>]+)</g)]
  .map(match => normalize(match[1].replace(/&amp;/g, "&").replace(/&nbsp;/g, " ")))
  .filter(value => /[\p{L}]/u.test(value) && value.length > 1);
const attributes = [...html.matchAll(/\b(?:placeholder|aria-label)="([^"]+)"/g)]
  .map(match => normalize(match[1]));
const intentionallyUntranslated = new Set(["AI", "Development Ecosystem", "ខ្មែរ", "简体中文"]);
const uiStrings = [...new Set([...visibleText, ...attributes])]
  .filter(value => !intentionallyUntranslated.has(value) && !/^https?:\/\//i.test(value));

// Audit static user-facing strings emitted by the browser application.
const appPatterns = [
  /\.textContent\s*=\s*"([^"]+)"/g,
  /\.innerHTML\s*=\s*"([^"]+)"/g,
  /showMessage\([^,\n]+,\s*"([^"]+)"/g,
  /(?:confirm|window\.confirm)\("([^"]+)"/g,
  /placeholder\s*=\s*"([^"]+)"/g,
  /new Error\("([^"]+)"/g
];
const dynamicFragments = new Set([
  "Remaining:", "Step", "Workflow", "Revoked", "Created @",
  "Revoke all sessions for @", "Archive project “",
  "Reject this workflow plan? Its pending tasks will be cancelled.",
  "Revoke every active session for @"
]);
const appStrings = new Set();
for (const pattern of appPatterns) {
  for (const match of app.matchAll(pattern)) {
    const value = normalize(match[1]);
    if (value && !dynamicFragments.has(value) && /[\p{L}]/u.test(value)) appStrings.add(value);
  }
}
const allUiStrings = [...new Set([...uiStrings, ...appStrings])];

for (const code of supported.filter(code => code !== "en")) {
  const missing = allUiStrings.filter(value => !dictionaries.get(code).has(value));
  if (missing.length) {
    throw new Error(code + " is missing " + missing.length + " static UI translations: " + missing.join(" | "));
  }
  console.log("✓ " + code + ": " + dictionaries.get(code).size + " unique translations; " + allUiStrings.length + " static HTML/app strings covered");
}
// Enforce the project-wide prohibition, not only the currently rendered UI.
const trackedFiles = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\\0").filter(Boolean);
const thaiScriptPattern = /[\\u0E00-\\u0E7F]/u;
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const thaiFiles = trackedFiles.filter(path => {
  if (!existsSync(path)) return false;
  const bytes = readFileSync(path);
  // NUL bytes and invalid UTF-8 identify binary content; scan all decodable text files,
  // including extensionless files and dotfiles such as Dockerfile, Makefile and .gitignore.
  if (bytes.includes(0)) return false;
  try {
    return thaiScriptPattern.test(utf8Decoder.decode(bytes));
  } catch {
    return false;
  }
});
if (thaiFiles.length) throw new Error("Thai script is prohibited in every tracked project text file: " + thaiFiles.join(", "));
console.log("✓ Project-wide Thai-script prohibition verified across " + trackedFiles.length + " tracked files");
console.log("✓ " + supported.length + " supported locales match the selector and dictionary declarations");
