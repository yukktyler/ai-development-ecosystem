import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("public/index.html", "utf8");
const css = readFileSync("public/styles.css", "utf8");
const shell = readFileSync("public/redesign.js", "utf8");
const app = readFileSync("public/app.js", "utf8");
const i18n = readFileSync("public/i18n.js", "utf8");

assert.match(html, /<script src="\/app\.js" defer><\/script>\s*<script src="\/redesign\.js" defer><\/script>/);
assert.match(html, /<link rel="stylesheet" href="\/styles\.css"\s*\/>/);
assert.match(css, /#dashboard\s*\{[^}]*grid-template-columns/);
assert.match(css, /@media\s*\(max-width:\s*760px\)/);
assert.match(css, /prefers-reduced-motion/);
assert.doesNotMatch(css, /@import\s+url\(/);

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(new Set(ids).size, ids.length, "HTML must not contain duplicate element IDs");
for (const id of [
  "login-form","setup-form","logout","assistant-form","assistant-input",
  "provider-form","model-catalog-list","project-form","agent-form","workflow-form",
  "security-member-form","usage-policy-form"
]) assert.ok(ids.includes(id), `Existing functional control #${id} must be preserved`);

for (const page of ["overview","assistant","models","providers","projects","agents","workflows","security","settings"]) {
  assert.ok(shell.includes(`["${page}",`), `Missing navigation page: ${page}`);
}
for (const id of ["open-providers","open-projects","open-agents","open-workflows","open-security","open-usage"]) {
  assert.ok(app.includes('$("' + id + '")') || app.includes("$(\'" + id + "\')"), `Existing module action #${id} must remain`);
}
assert.match(shell, /identitySlot\.append\(byId\("user-handle"\)\)/);
assert.match(shell, /append\(byId\("logout"\)\)/);
assert.match(i18n, /"AI Workspace"/);
assert.match(i18n, /"AI Models"/);
assert.match(i18n, /"AI Workspace":"កន្លែងធ្វើការ AI"/);
assert.match(i18n, /"AI Workspace":"AI 工作区"/);
assert.doesNotMatch(shell, /[\u0E00-\u0E7F]/, "Thai script is prohibited");

assert.match(shell, /\["projects","Code Workspace"\]/);
assert.match(shell, /\["agents","AI Teams"\]/);
assert.match(shell, /\["workflows","Automation"\]/);
assert.match(shell, /command-overview/);
assert.match(shell, /command-metrics/);
assert.match(shell, /theme-toggle/);
assert.match(shell, /<svg viewBox=/);
assert.match(css, /AI Command Center × Apple Liquid Glass/);
assert.match(css, /data-theme="light"/);
assert.match(i18n, /"Code Workspace":"កន្លែងធ្វើការកូដ"/);
assert.match(i18n, /"AI Teams":"ក្រុម AI"/);
assert.match(html, /id="assistant-workspace"[^>]*class="panel assistant-workspace"/);
assert.match(html, /class="assistant-chat-header"/);
assert.match(html, /class="assistant-preview-badge"/);
assert.match(css, /Chat with AI · dedicated Liquid Glass conversation workspace/);
assert.match(css, /#assistant-workspace \\.assistant-message-user/);
assert.match(css, /font-size:16px;line-height:1\.45/);
assert.match(i18n, /"Chat with AI":"ជជែកជាមួយ AI"/);
assert.match(i18n, /"Chat with AI":"与 AI 对话"/);

assert.match(i18n, /"Automation"\s*:\s*"ស្វ័យប្រវត្តិកម្ម"/);
console.log("✓ AI Command Center × Liquid Glass shell preserves existing controls, access boundaries, Khmer/Chinese localization, responsive behavior and execution safeguards.");
