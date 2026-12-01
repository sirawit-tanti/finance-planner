export type Platform = "ios" | "android" | "desktop";

/** iPadOS 13+ reports itself as a Mac; touch points tell them apart. */
export function detectPlatform(ua: string, maxTouchPoints = 0): Platform {
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Macintosh/i.test(ua) && maxTouchPoints > 1) return "ios";
  if (/Android/i.test(ua)) return "android";

  return "desktop";
}

/** "Add to Home Screen" is only offered by Safari on iOS (other iOS browsers cannot install). */
export function isIosSafari(ua: string, maxTouchPoints = 0): boolean {
  return (
    detectPlatform(ua, maxTouchPoints) === "ios" &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(ua)
  );
}

interface Env {
  matchMedia?: (query: string) => { matches: boolean };
  navigator?: object;
}

/** Running as an installed app (display-mode: standalone, or the iOS "standalone" flag). */
export function isStandalone(env: Env = window): boolean {
  const byMedia =
    env.matchMedia?.("(display-mode: standalone)").matches === true;
  const byIos =
    (env.navigator as { standalone?: boolean } | undefined)?.standalone ===
    true;

  return byMedia || byIos;
}
