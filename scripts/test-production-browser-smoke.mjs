import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseUrl = process.env.WORKER_URL || "https://ai-development-ecosystem.astersignal.workers.dev";
const expectedSha = process.env.EXPECTED_WORKER_SHA;
assert.ok(expectedSha, "EXPECTED_WORKER_SHA must be provided by the deployment workflow");

const browser = await chromium.launch({ headless: true });
const failures = [];
try {
  for (const viewport of [
    { name: "mobile-web", width: 390, height: 844 },
    { name: "desktop-web", width: 1440, height: 900 }
  ]) {
    const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
    page.on("pageerror", error => failures.push(viewport.name + ": " + error.message));

    const response = await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 30000 });
    assert.equal(response?.status(), 200, viewport.name + ": landing page must return HTTP 200");
    assert.ok(await response?.headerValue("content-security-policy"), "Content-Security-Policy header must be present");
    await page.locator("#login-panel:not(.hidden)").waitFor({ state: "visible", timeout: 15000 });

    assert.match(await page.title(), /AI Development Ecosystem/);
    await page.getByRole("heading", { name: /Build with an AI team/i }).waitFor({ state: "visible" });
    await page.locator("#login-username").waitFor({ state: "visible" });
    await page.locator("#login-password").waitFor({ state: "visible" });

    const authStatus = await page.evaluate(async () => {
      const response = await fetch("/api/auth/status", { credentials: "same-origin" });
      if (!response.ok) throw new Error("auth status returned HTTP " + response.status);
      return response.json();
    });
    assert.equal(authStatus.initialized, true, "production must remain initialized");
    assert.equal(authStatus.bootstrapConfigured, true, "Owner bootstrap must remain configured");

    const health = await page.evaluate(async () => {
      const response = await fetch("/api/health", { credentials: "same-origin" });
      if (!response.ok) throw new Error("health returned HTTP " + response.status);
      return response.json();
    });
    assert.equal(health.status, "ok");
    assert.equal(health.database, "connected");
    assert.equal(health.releaseId, expectedSha, "health release identity must match the exact deployed commit");
    assert.equal(health.workerVersion?.tag, expectedSha, "browser must be served by the exact commit under test");

    const languageValues = await page.locator("#language-select option").evaluateAll(options => options.map(option => option.value));
    assert.deepEqual(languageValues, ["en", "km", "zh"], "only supported locale options should be exposed");
    const bodyText = await page.locator("body").innerText();
    assert.equal(/[\u0E00-\u0E7F]/u.test(bodyText), false, "Thai script must not appear in the interface");

    const dimensions = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth
    }));
    assert.ok(dimensions.documentWidth <= dimensions.viewportWidth + 1,
      viewport.name + ": horizontal page overflow (" + dimensions.documentWidth + "px > " + dimensions.viewportWidth + "px)");

    await page.close();
    console.log("PASS " + viewport.name + ": page, auth shell, security headers, locale policy, release identity, and responsive width");
  }
  assert.deepEqual(failures, [], "browser JavaScript runtime must not throw");
} finally {
  await browser.close();
}
