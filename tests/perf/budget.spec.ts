import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, devices, expect } from "@playwright/test";
import sharp from "sharp";
import { signUpHost, test, tomorrowAt } from "../e2e/support";

/*
 * Performance budget for the two pages most people see: the landing page and an invite
 * with a cover photo (P13). Each page is loaded three times in a fresh browser, throttled
 * like Lighthouse's mobile preset (slow 4G, 4x slower CPU), and the medians are checked
 * against tests/perf/budgets.json. Bytes count what the page loads up to its load event (not
 * the idle-time prefetching of linked pages). Bytes, fonts and layout shift are the hard limits; the
 * largest paint has a generous ceiling, because timing is noisy on shared CI machines.
 *
 *   pnpm run test:perf          (app running at E2E_BASE_URL, with Mailpit, like e2e)
 *
 * To raise a budget on purpose, change budgets.json in the same commit and say why.
 */

type Budget = {
  maxTransferKb: number;
  maxScriptKb: number;
  maxFontFiles: number;
  maxCls: number;
  maxLcpMs: number;
};
type Sample = {
  transferKb: number;
  scriptKb: number;
  fontFiles: number;
  requests: number;
  cls: number;
  lcpMs: number;
};

const budgets = JSON.parse(readFileSync(join(__dirname, "budgets.json"), "utf8")) as Record<
  "landing" | "invite",
  Budget
>;
const RUNS = 3;

// Lighthouse's mobile throttling: 150 ms round trip, 1.6 Mbit/s down, 750 kbit/s up, 4x CPU.
const NETWORK = {
  offline: false,
  latency: 150,
  downloadThroughput: (1638.4 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};

async function measure(browser: Browser, url: string): Promise<Sample> {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const w = window as unknown as { __perf: { lcp: number; cls: number } };
    w.__perf = { lcp: 0, cls: 0 };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) w.__perf.lcp = entry.startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!entry.hadRecentInput) w.__perf.cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });

  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", NETWORK);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  // Only what the page needs to load counts: requests sent before the load event. After it,
  // Next prefetches the routes behind visible links (/signup, /login) when the browser is idle;
  // that helps visitors, and whether a run catches it is down to timing.
  await cdp.send("Page.enable");
  const types = new Map<string, string>();
  const beforeLoad = new Set<string>();
  let loaded = false;
  let transfer = 0;
  let script = 0;
  let fonts = 0;
  let requests = 0;
  cdp.on("Page.loadEventFired", () => {
    loaded = true;
  });
  cdp.on("Network.requestWillBeSent", (event) => {
    if (!loaded) beforeLoad.add(event.requestId);
  });
  cdp.on("Network.responseReceived", (event) => types.set(event.requestId, event.type));
  cdp.on("Network.loadingFinished", (event) => {
    if (!beforeLoad.has(event.requestId)) return;
    requests += 1;
    transfer += event.encodedDataLength;
    const type = types.get(event.requestId);
    if (type === "Script") script += event.encodedDataLength;
    if (type === "Font") fonts += 1;
  });

  await page.goto(url, { waitUntil: "load" });
  await page.waitForLoadState("networkidle");
  // Let late layout shifts and the final largest paint be recorded.
  await page.waitForTimeout(1500);
  const perf = await page.evaluate(
    () => (window as unknown as { __perf: { lcp: number; cls: number } }).__perf,
  );
  await context.close();
  return {
    transferKb: Math.round(transfer / 1024),
    scriptKb: Math.round(script / 1024),
    fontFiles: fonts,
    requests,
    cls: Number(perf.cls.toFixed(3)),
    lcpMs: Math.round(perf.lcp),
  };
}

function median(samples: Sample[]): Sample {
  const pick = (key: keyof Sample) => {
    const sorted = samples.map((sample) => sample[key]).sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 0;
  };
  return {
    transferKb: pick("transferKb"),
    scriptKb: pick("scriptKb"),
    fontFiles: pick("fontFiles"),
    requests: pick("requests"),
    cls: pick("cls"),
    lcpMs: pick("lcpMs"),
  };
}

const results: Record<string, { median: Sample; runs: Sample[]; budget: Budget }> = {};

function check(name: "landing" | "invite", runs: Sample[]) {
  const result = median(runs);
  const budget = budgets[name];
  results[name] = { median: result, runs, budget };
  mkdirSync("test-results", { recursive: true });
  writeFileSync(join("test-results", "perf-budget.json"), JSON.stringify(results, null, 2));
  console.log(`${name}: ${JSON.stringify(result)} (budget ${JSON.stringify(budget)})`);

  expect
    .soft(result.transferKb, `${name}: transferred KB`)
    .toBeLessThanOrEqual(budget.maxTransferKb);
  expect.soft(result.scriptKb, `${name}: JavaScript KB`).toBeLessThanOrEqual(budget.maxScriptKb);
  expect.soft(result.fontFiles, `${name}: font files`).toBeLessThanOrEqual(budget.maxFontFiles);
  expect.soft(result.cls, `${name}: layout shift`).toBeLessThanOrEqual(budget.maxCls);
  // A page whose main content fades in from transparent reports no largest paint at all.
  expect.soft(result.lcpMs, `${name}: largest paint recorded`).toBeGreaterThan(0);
  expect.soft(result.lcpMs, `${name}: largest paint ms`).toBeLessThanOrEqual(budget.maxLcpMs);
}

test("the landing page stays within its budget", async ({ browser, baseURL }) => {
  const runs: Sample[] = [];
  for (let i = 0; i < RUNS; i++) runs.push(await measure(browser, `${baseURL}/`));
  check("landing", runs);
});

test("an invite with a cover photo stays within its budget", async ({ page, browser, baseURL }) => {
  await signUpHost(page);
  await page.goto("/dashboard/events/new");
  await page.getByLabel("Event name").fill("Beach day in Batroun");
  await page.getByLabel("Starts").fill(tomorrowAt(14));
  await page.getByLabel("Place name").fill("Pierre & Friends");
  await page
    .getByRole("radiogroup", { name: "Theme" })
    .getByRole("radio", { name: "Sunset" })
    .click();
  const cover = await sharp({
    create: { width: 1600, height: 900, channels: 3, background: "#f08a5d" },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg width="1600" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf7a"/><stop offset="1" stop-color="#7a3b8f"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><circle cx="1100" cy="560" r="170" fill="#fff3c4"/></svg>',
        ),
      },
    ])
    .jpeg({ quality: 85 })
    .toBuffer();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "cover.jpg", mimeType: "image/jpeg", buffer: cover });
  await page.getByRole("button", { name: "Create invite" }).click();
  await expect(page).toHaveURL(/\/dashboard\/events\/[0-9a-f-]{36}/);
  const href = await page.getByRole("link", { name: "View invite" }).first().getAttribute("href");

  const runs: Sample[] = [];
  for (let i = 0; i < RUNS; i++) runs.push(await measure(browser, `${baseURL}${href}`));
  check("invite", runs);
});
