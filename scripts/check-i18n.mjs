import { readFileSync } from "node:fs";

const source = readFileSync("public/i18n.js", "utf8");
const html = readFileSync("public/index.html", "utf8");
const dictionaryStart = source.indexOf("const dictionaries = {");
const supportedStart = source.indexOf("const supported = new Set", dictionaryStart);
if (dictionaryStart < 0 || supportedStart < 0) {
  throw new Error("Could not locate localization dictionaries or supported locale declaration.");
}

const dictionaryText = source.slice(dictionaryStart, supportedStart);
const dictionaries = new Map();
const lines = dictionaryText.split(/\r?\n/);
let locale = null;
let entries = [];

function finishLocale() {
  if (!locale) return;
  const keys = [];
  for (const line of entries) {
    const match = line.match(/^\s*"((?:[^"\\]|\\.)+)"\s*:/);
    if (match) keys.push(match[1]);
  }
  const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
  if (duplicates.length) {
    throw new Error(`Duplicate ${locale} translation keys: ${[...new Set(duplicates)].join(", ")}`);
  }
  dictionaries.set(locale, new Set(keys));
  locale = null;
  entries = [];
}

for (const line of lines) {
  const empty = line.match(/^    ([a-z]{2}): \{\},?$/);
  if (empty) {
    dictionaries.set(empty[1], new Set());
    continue;
  }
  const start = line.match(/^    ([a-z]{2}): \{$/);
  if (start) {
    finishLocale();
    locale = start[1];
    continue;
  }
  if (locale && /^    \},?$/.test(line)) {
    finishLocale();
    continue;
  }
  if (locale && /^    \}$/.test(line)) {
    finishLocale();
    continue;
  }
  if (locale) entries.push(line);
}

const supportedMatch = source.match(/const supported = new Set\(\[([^\]]*)\]\)/);
if (!supportedMatch) throw new Error("Could not locate supported locale list.");
const supported = [...supportedMatch[1].matchAll(/"([a-z]{2})"/g)].map(match => match[1]);
const declared = [...dictionaries.keys()];
if (supported.length !== declared.length || supported.some(code => !dictionaries.has(code))) {
  throw new Error(`Supported locales [${supported.join(", ")}] do not match dictionaries [${declared.join(", ")}].`);
}

const htmlLocales = [...html.matchAll(/<option value="([a-z]{2})">/g)].map(match => match[1]);
if (supported.some(code => !htmlLocales.includes(code))) {
  throw new Error("A supported locale is missing from the language selector.");
}

const translatable = declared.filter(code => code !== "en");
const reference = translatable[0];
for (const code of translatable.slice(1)) {
  const missing = [...dictionaries.get(reference)].filter(key => !dictionaries.get(code).has(key));
  const extra = [...dictionaries.get(code)].filter(key => !dictionaries.get(reference).has(key));
  if (missing.length || extra.length) {
    throw new Error(`${code} key parity failed against ${reference}: ${missing.length} missing, ${extra.length} extra.`);
  }
}
for (const code of translatable) {
  console.log(`✓ ${code}: ${dictionaries.get(code).size} unique translation keys`);
}
console.log(`✓ ${supported.length} supported locales match the selector and dictionary declarations`);
