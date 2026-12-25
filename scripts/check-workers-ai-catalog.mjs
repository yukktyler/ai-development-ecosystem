import { readFileSync } from "node:fs";

const migration = readFileSync("database/migrations/0012_workers_ai_free_model_catalog.sql", "utf8");
const requiredModels = [
  "@cf/zai-org/glm-4.7-flash",
  "@cf/google/gemma-4-26b-a4b-it"
];
for (const model of requiredModels) {
  if (!migration.includes(model)) throw new Error("Missing documented free model: " + model);
}
if (!/\benabled\s*\)\s*\nSELECT[\s\S]*?,\s*0\s*\nFROM providers/i.test(migration)) {
  throw new Error("Workers AI catalog seeds must remain disabled by default.");
}
const paidOnlyModels = [
  "@cf/moonshotai/kimi-k2.6",
  "@cf/moonshotai/kimi-k2.7-code",
  "@cf/zai-org/glm-5.2",
  "@cf/zai-org/glm-5.3",
  "@cf/deepseek-ai/deepseek-v4-pro-0813"
];
for (const model of paidOnlyModels) {
  if (migration.includes(model)) throw new Error("Paid-only model must not be seeded: " + model);
}
if (/[\u0E00-\u0E7F]/u.test(migration)) throw new Error("Thai script is prohibited.");
console.log("✓ Workers AI free-tier catalog seeds are present, disabled, and exclude paid-only models.");
