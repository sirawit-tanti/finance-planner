import { describe, expect, it } from "vitest";
import html from "../../index.html?raw";
import viteConfigRaw from "../../vite.config.ts?raw";
import serviceWorkerRaw from "../sw.ts?raw";

// A formatter may change quote style and line endings: compare the meaning, not the formatting.
const normalize = (text: string): string =>
  text.replace(/\r\n/g, "\n").replace(/"/g, "'");
const serviceWorker = normalize(serviceWorkerRaw);
const viteConfig = normalize(viteConfigRaw);

/** The PWA promises, checked against the real files. A failure means a rule of the project was broken. */
describe("service worker contract", () => {
  it("never caches API answers: no runtime caching strategy, and /api is excluded from the navigation fallback", () => {
    for (const strategy of [
      "StaleWhileRevalidate",
      "NetworkFirst",
      "CacheFirst",
      "workbox-strategies",
    ]) {
      expect(serviceWorker).not.toContain(strategy);
    }
    expect(serviceWorker).toContain(String.raw`/^\/api\//`);
  });

  it("activates a new version only when the app asks, then takes control of open pages", () => {
    expect(serviceWorker).toContain("SKIP_WAITING");
    expect(serviceWorker.match(/skipWaiting/g)).toHaveLength(1);
    expect(serviceWorker).toContain("clients.claim()");
  });

  it("wakes open windows for Background Sync instead of syncing without the token", () => {
    expect(serviceWorker).toContain("'sync-outbox'");
    expect(serviceWorker).toContain("RUN_SYNC");
  });
});

describe("manifest and build config contract", () => {
  it("is installable: standalone, the three icons, and a maskable one", () => {
    expect(viteConfig).toContain("display: 'standalone'");
    expect(viteConfig).toContain("start_url: '/'");
    expect(viteConfig).toContain("sizes: '192x192'");
    expect(viteConfig).toContain("sizes: '512x512'");
    expect(viteConfig).toContain("purpose: 'maskable'");
  });

  it("updates on request only, and does not run a worker in dev", () => {
    expect(viteConfig).toContain("registerType: 'prompt'");
    expect(viteConfig).toMatch(/enabled:\s*false/);
    expect(viteConfig).toContain("strategies: 'injectManifest'");
  });
});

describe("index.html contract", () => {
  it("is Thai, fills the whole phone screen, and has both theme colours and the home-screen icon", () => {
    expect(html).toContain('lang="th"');
    expect(html).toContain("viewport-fit=cover");
    expect(html.match(/name="theme-color"/g)).toHaveLength(2);
    expect(html).toContain("apple-touch-icon");
    expect(html).toContain("finance.theme"); // the no-flash dark mode script
    expect(html).not.toContain("vite.svg");
  });
});
