import { readFileSync } from "node:fs";

const source = readFileSync("public/i18n.js", "utf8");
const html = readFileSync("public/index.html", "utf8");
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
const declared = [...dictionaries.keys()];
if (supported.length !== declared.length || supported.some(code => !dictionaries.has(code))) {
  throw new Error("Supported locales [" + supported.join(", ") + "] do not match dictionaries [" + declared.join(", ") + "].");
}

const htmlLocales = [...html.matchAll(/<option value="([a-z]{2})">/g)].map(match => match[1]);
if (supported.some(code => !htmlLocales.includes(code))) {
  throw new Error("A supported locale is missing from the language selector.");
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

for (const code of supported.filter(code => code !== "en")) {
  const missing = uiStrings.filter(value => !dictionaries.get(code).has(value));
  if (missing.length) {
    throw new Error(code + " is missing " + missing.length + " static UI translations: " + missing.join(" | "));
  }
  console.log("✓ " + code + ": " + dictionaries.get(code).size + " unique translations; " + uiStrings.length + " static UI strings covered");
}
console.log("✓ " + supported.length + " supported locales match the selector and dictionary declarations");
