import { axe } from "jest-axe";

/**
 * Accessibility violations as readable strings (an empty list = fine). jsdom has no layout, so the
 * colour-contrast rule cannot run (jest-axe switches it off); "region" is off because a single page
 * rendered without the app layout has no landmarks around it by design.
 */
export async function a11yViolations(
  container: HTMLElement,
): Promise<string[]> {
  const results = await axe(container, {
    rules: { region: { enabled: false } },
  });

  return results.violations.map(
    (v) =>
      `${v.id}: ${v.help} [${v.nodes
        .slice(0, 3)
        .map((n) => String(n.target))
        .join(" | ")}]`,
  );
}
