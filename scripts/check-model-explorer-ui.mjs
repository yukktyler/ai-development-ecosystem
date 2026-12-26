import { readFileSync } from "node:fs";
const html = readFileSync("public/index.html", "utf8");
const app = readFileSync("public/app.js", "utf8");
const i18n = readFileSync("public/i18n.js", "utf8");
const css = readFileSync("public/styles.css", "utf8");
const source = readFileSync("src/index.ts", "utf8");
const requiredIds = ["model-explorer","model-catalog-filters","model-catalog-search","model-catalog-provider","model-catalog-modality","model-catalog-list","model-catalog-count","model-catalog-prev","model-catalog-next"];
for (const id of requiredIds) if (!html.includes('id="' + id + '"')) throw new Error("Missing Model Explorer element: " + id);
for (const token of ["/api/providers/unified-registry","loadModelCatalogFacets","renderModelCatalog","Catalog only · Disabled","Operational · Execution locked","Unified model registry loaded."]) if (!app.includes(token)) throw new Error("Missing Model Explorer behavior: " + token);
for (const token of ["/api/providers/unified-registry", "buildUnifiedModelRegistry", "providerCallsAllowed: false", "paidFallbackAllowed: false"]) if (!source.includes(token)) throw new Error("Unified registry API safety is missing: " + token);
if (!css.includes(".model-catalog-item") || !css.includes("@media(max-width:430px)")) throw new Error("Responsive Model Explorer styles are missing.");
for (const locale of ["km","zh"]) {
 const start=i18n.indexOf("    "+locale+": {");
 const end=locale==="km"?i18n.indexOf("    zh: {",start):i18n.indexOf("\n  };",start);
 const block=i18n.slice(start,end);
 for (const key of ["Unified Model Catalog","All providers","All modalities","Catalog only · Disabled","No models match these filters."]) if(!block.includes(JSON.stringify(key))) throw new Error(locale+" translation missing: "+key);
}
if (/[\u0E00-\u0E7F]/u.test(html+app+css)) throw new Error("Thai script is prohibited.");
console.log("✓ Unified Model Explorer UI, filters, pagination, disabled-state labels, responsive layout, and localization are present.");
