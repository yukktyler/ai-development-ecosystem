import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const BASE_URL = "http://127.0.0.1:8787";
const BOOTSTRAP_KEY = "local-browser-only-bootstrap-key";
const OWNER_USERNAME = "browser_owner";
const OWNER_PASSWORD = "Browser-Owner-Test-Password-2026";
const CREDENTIAL_KEY = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
const WRANGLER = ["exec", "--yes", "--package=wrangler@4.177.0", "--", "wrangler"];

function runWrangler(args) {
  const result = spawnSync("npm", [...WRANGLER, ...args], {
    encoding: "utf8",
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
    timeout: 120_000
  });
  if (result.status !== 0) {
    throw new Error(`Wrangler failed: ${args.join(" ")}\n${result.stdout || ""}\n${result.stderr || ""}`);
  }
}

async function waitForWorker(child) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null) throw new Error("Local Worker exited before becoming ready.");
    try {
      const response = await fetch(`${BASE_URL}/api/health`);
      const body = await response.json();
      if (response.ok && body.status === "ok" && body.database === "connected") return;
    } catch {}
    await delay(1000);
  }
  throw new Error("Local Worker did not become ready.");
}

runWrangler(["d1", "migrations", "apply", "ai-development-ecosystem", "--local", "--force"]);
const worker = spawn("npm", [
  ...WRANGLER, "dev", "--local", "--ip", "127.0.0.1", "--port", "8787",
  "--var", `OWNER_BOOTSTRAP_KEY:${BOOTSTRAP_KEY}`,
  "--var", `CREDENTIAL_ENCRYPTION_KEY:${CREDENTIAL_KEY}`,
  "--log-level", "error"
], { stdio: "ignore", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } });

const browser = await chromium.launch({ headless: true });
const runtimeErrors = [];
try {
  await waitForWorker(worker);

  for (const viewport of [
    { name: "mobile", width: 390, height: 844 },
    { name: "desktop", width: 1440, height: 900 }
  ]) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    page.on("pageerror", error => runtimeErrors.push(`${viewport.name}: ${error.message}`));

    const landing = await page.goto(BASE_URL, { waitUntil: "networkidle", timeout: 30000 });
    assert.equal(landing?.status(), 200, `${viewport.name}: landing page`);
    if (viewport.name === "mobile") {
      await page.locator("#setup-panel:not(.hidden)").waitFor({ state: "visible" });
      await page.locator("#bootstrap-key").fill(BOOTSTRAP_KEY);
      await page.locator("#setup-username").fill(OWNER_USERNAME);
      await page.locator("#setup-display").fill("Browser Test Owner");
      await page.locator("#setup-password").fill(OWNER_PASSWORD);
      await page.locator("#setup-organization").fill("Browser Test Workspace");
      await page.getByRole("button", { name: "Create Owner workspace" }).click();
      await page.locator("#dashboard:not(.hidden)").waitFor({ state: "visible", timeout: 15000 });
      await page.locator("#assistant-workspace").waitFor({ state: "visible" });

      await page.locator("#assistant-input").fill("Create a simple project plan for a demo website.");
      await page.locator("#assistant-send").click();
      await page.getByText("Request saved. AI execution remains paused; no model was called.").waitFor({ timeout: 15000 });
      await page.locator("#assistant-messages").getByText("Create a simple project plan for a demo website.").waitFor();

      await page.locator("#open-projects").click();
      await page.locator("#projects-center:not(.hidden)").waitFor();
      await page.locator("#project-name").fill("Browser Journey Project");
      await page.locator("#project-description").fill("Created by authenticated browser E2E.");
      await page.locator("#create-project").click();
      await page.getByText("Browser Journey Project").waitFor({ timeout: 15000 });

      await page.locator("#projects-back").click();
      await page.locator("#open-providers").click();
      await page.locator("#provider-center:not(.hidden)").waitFor();
      await page.locator("#model-explorer").waitFor();
      await page.locator("#model-catalog-status").waitFor();
      await page.locator("#provider-back").click();

      await page.locator("#logout").click();
      await page.locator("#login-panel:not(.hidden)").waitFor();
    } else {
      await page.locator("#login-panel:not(.hidden)").waitFor({ state: "visible" });
      await page.locator("#login-username").fill(OWNER_USERNAME);
      await page.locator("#login-password").fill(OWNER_PASSWORD);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.waitForFunction(() =>
        !document.querySelector("#dashboard")?.classList.contains("hidden") ||
        Boolean(document.querySelector("#auth-message")?.textContent?.trim()), null, { timeout: 15000 });
      if (await page.locator("#login-organization-field").isVisible()) {
        await page.locator("#login-organization").selectOption({ index: 0 });
        await page.getByRole("button", { name: "Sign in" }).click();
      }
      await page.locator("#dashboard:not(.hidden)").waitFor({ state: "visible", timeout: 15000 })
        .catch(async error => { throw new Error("Desktop Owner login failed: " + await page.locator("#auth-message").innerText() + "; " + error.message); });
      await page.locator("#open-workflows").click();
      await page.locator("#workflows-center:not(.hidden)").waitFor();
      await page.locator("#workflow-form").waitFor();
      await page.locator("#workflows-back").click();
      await page.locator("#dashboard-home").waitFor({ state: "visible" });
      await page.locator("#logout").click();
      await page.locator("#login-panel:not(.hidden)").waitFor();
    }

    const dimensions = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth
    }));
    assert.ok(dimensions.documentWidth <= dimensions.viewportWidth + 1,
      `${viewport.name}: horizontal overflow ${dimensions.documentWidth}px > ${dimensions.viewportWidth}px`);
    const bodyText = await page.locator("body").innerText();
    assert.equal(/[\u0E00-\u0E7F]/u.test(bodyText), false, "Thai script must not appear in the UI");
    await context.close();
    console.log(`PASS ${viewport.name}: first-run/login, authenticated workspace, project, assistant, provider catalog, workflow view, logout, no overflow`);
  }

  assert.deepEqual(runtimeErrors, [], "Browser JavaScript must not throw");
  console.log("PASS authenticated browser journeys completed against isolated local D1; no production credentials or provider calls used.");
} finally {
  await browser.close();
  worker.kill("SIGTERM");
  await Promise.race([new Promise(resolve => worker.once("exit", resolve)), delay(5000)]);
}
