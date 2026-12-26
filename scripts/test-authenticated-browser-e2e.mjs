import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const BASE_URL = "http://127.0.0.1:8788";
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

async function assertResponsive(page, name) {
  const dimensions = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth
  }));
  assert.ok(dimensions.documentWidth <= dimensions.viewportWidth + 1,
    `${name}: horizontal overflow ${dimensions.documentWidth}px > ${dimensions.viewportWidth}px`);
  const bodyText = await page.locator("body").innerText();
  assert.equal(/[\u0E00-\u0E7F]/u.test(bodyText), false, "Thai script must not appear in the UI");
}

rmSync(".wrangler/state", { recursive: true, force: true });
runWrangler(["d1", "migrations", "apply", "ai-development-ecosystem", "--local", "--force"]);
const worker = spawn("npm", [
  ...WRANGLER, "dev", "--local", "--ip", "127.0.0.1", "--port", "8788",
  "--var", `OWNER_BOOTSTRAP_KEY:${BOOTSTRAP_KEY}`,
  "--var", `CREDENTIAL_ENCRYPTION_KEY:${CREDENTIAL_KEY}`,
  "--log-level", "error"
], { detached: process.platform !== "win32", stdio: "ignore", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } });

const browser = await chromium.launch({ headless: true });
const runtimeErrors = [];
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
try {
  await waitForWorker(worker);
  const page = await context.newPage();
  page.on("pageerror", error => runtimeErrors.push(error.message));

  const landing = await page.goto(BASE_URL, { waitUntil: "networkidle", timeout: 30000 });
  assert.equal(landing?.status(), 200, "landing page must return HTTP 200");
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

  await page.locator('.workspace-nav [data-page="projects"]').click();
  await page.locator("#projects-center:not(.hidden)").waitFor();
  await page.locator("#project-name").fill("Browser Journey Project");
  await page.locator("#project-description").fill("Created by authenticated browser E2E.");
  await page.locator("#create-project").click();
  await page.getByText("Browser Journey Project").waitFor({ timeout: 15000 });
  await page.locator("#projects-back").click();
  await page.locator("#dashboard-home").waitFor({ state: "visible" });

  await page.locator('.workspace-nav [data-page="providers"]').click();
  await page.locator("#provider-center:not(.hidden)").waitFor();
  await page.locator("#model-explorer").waitFor();
  await page.locator("#model-catalog-status").waitFor();
  await page.locator("#provider-back").click();
  await page.locator("#dashboard-home").waitFor({ state: "visible" });
  await assertResponsive(page, "mobile");
  console.log("PASS mobile: Owner bootstrap, authenticated assistant, project creation, provider catalog, logout-ready dashboard, no overflow");

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.workspace-nav [data-page="workflows"]').click();
  await page.locator("#workflows-center:not(.hidden)").waitFor();
  await page.locator("#workflow-form").waitFor();
  await page.locator("#workflows-back").click();
  await page.locator("#dashboard-home").waitFor({ state: "visible" });
  await assertResponsive(page, "desktop");
  // Verify role-specific dashboard navigation using real authenticated browser sessions.
  const roleFixtures = [
    { username: "browser_admin", password: "Browser-Admin-Test-Password-2026", role: "admin" },
    { username: "browser_developer", password: "Browser-Developer-Test-Password-2026", role: "developer" },
    { username: "browser_viewer", password: "Browser-Viewer-Test-Password-2026", role: "viewer" }
  ];
  const roleCreation = await page.evaluate(async fixtures => {
    const results = [];
    for (const fixture of fixtures) {
      const response = await fetch("/api/security/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ username: fixture.username, password: fixture.password, displayName: fixture.role, role: fixture.role })
      });
      const body = await response.json();
      results.push({ status: response.status, role: body.member?.role, username: fixture.username });
    }
    return results;
  }, roleFixtures);
  assert.deepEqual(roleCreation.map(item => item.status), [201, 201, 201], "Owner must create role-specific browser fixtures");
  assert.deepEqual(roleCreation.map(item => item.role), ["admin", "developer", "viewer"]);

  for (const fixture of roleFixtures) {
    await page.locator("#logout").click();
    await page.locator("#login-panel:not(.hidden)").waitFor();
    await page.locator("#login-username").fill(fixture.username);
    await page.locator("#login-password").fill(fixture.password);
    const loginResponsePromise = page.waitForResponse(response =>
      response.url().endsWith("/api/auth/login") && response.request().method() === "POST", { timeout: 20000 });
    await page.locator("#login-form button[type='submit']").click();
    const loginResponse = await loginResponsePromise;
    const loginBody = await loginResponse.json();
    assert.equal(loginResponse.status(), 200, `${fixture.role}: login API failed: ${JSON.stringify(loginBody)}`);
    if (loginBody.requiresOrganizationSelection) {
      await page.locator("#login-organization-field:not(.hidden)").waitFor({ timeout: 10000 });
      await page.locator("#login-organization").selectOption({ index: 0 });
      const selectedLogin = page.waitForResponse(response =>
        response.url().endsWith("/api/auth/login") && response.request().method() === "POST", { timeout: 20000 });
      await page.locator("#login-form button[type='submit']").click();
      const selectedResponse = await selectedLogin;
      const selectedBody = await selectedResponse.json();
      assert.equal(selectedResponse.status(), 200, `${fixture.role}: workspace login failed: ${JSON.stringify(selectedBody)}`);
    }
    await page.locator("#dashboard:not(.hidden)").waitFor({ state: "visible", timeout: 15000 });
    const securityButtonHidden = await page.locator("#open-security").evaluate(element => element.hidden);
    assert.equal(securityButtonHidden, fixture.role === "developer" || fixture.role === "viewer",
      `${fixture.role}: Security Center visibility must match Owner/Admin access`);
    if (fixture.role === "admin") {
      await page.locator('.workspace-nav [data-page="security"]').click();
      await page.locator("#security-center:not(.hidden)").waitFor({ timeout: 15000 });
      await page.locator("#security-back").click();
      await page.locator("#dashboard-home").waitFor({ state: "visible" });
    }
    await assertResponsive(page, `${fixture.role} browser`);
    console.log(`PASS ${fixture.role}: authenticated dashboard role visibility and responsive layout`);
  }
  await page.locator("#logout").click();
  await page.locator("#login-panel:not(.hidden)").waitFor();
  assert.deepEqual(runtimeErrors, [], "Browser JavaScript must not throw");
  console.log("PASS desktop: authenticated workflow navigation, logout, responsive width, no Thai script, no runtime errors");
  console.log("PASS authenticated browser journeys used isolated local D1 and local-only credentials; no production credentials or provider calls used.");
} finally {
  await context.close();
  await browser.close();
  try { if (worker.pid && process.platform !== "win32") process.kill(-worker.pid, "SIGTERM"); else worker.kill("SIGTERM"); } catch { worker.kill("SIGTERM"); }
  await Promise.race([new Promise(resolve => worker.once("exit", resolve)), delay(5000)]);
}
