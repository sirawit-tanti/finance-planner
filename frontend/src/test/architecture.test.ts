import { describe, expect, it } from "vitest";

// Every source file as text. Test files and test helpers are left out (they may mention these patterns).
const modules = import.meta.glob("/src/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;
const sources = Object.entries(modules).filter(
  ([path]) => !/\.test\.tsx?$/.test(path) && !path.startsWith("/src/test/"),
);

function offenders(pattern: RegExp, allowed: string[] = []): string[] {
  return sources
    .filter(([path, text]) => pattern.test(text) && !allowed.includes(path))
    .map(([path]) => path);
}

describe("architecture rules", () => {
  it("money is never parsed with parseFloat", () => {
    expect(offenders(/parseFloat\(/)).toEqual([]);
  });

  it("toFixed is used only where a decimal library or a chart/size label needs it", () => {
    expect(
      offenders(/\.toFixed\(/, [
        "/src/lib/money/exact.ts",
        "/src/lib/format/money.ts",
        "/src/lib/format/chart.ts",
        "/src/features/pwa/storage.ts",
      ]),
    ).toEqual([]);
  });

  it("only the api layer talks to the network (React talks to Laravel through lib/api)", () => {
    expect(
      offenders(/(?<![\w.])fetch\(/, [
        "/src/lib/api/client.ts",
        "/src/lib/api/download.ts",
      ]),
    ).toEqual([]);
  });

  it("financial data is never written to localStorage", () => {
    const writers = sources
      .filter(([, text]) => /localStorage\.setItem\(/.test(text))
      .map(([path]) => path);

    // Only small preferences and the session may use it.
    expect(writers.sort()).toEqual(
      [
        "/src/components/theme/ThemeProvider.tsx",
        "/src/features/pwa/InstallCard.tsx",
        "/src/lib/auth/session.ts",
      ].sort(),
    );
  });
});
