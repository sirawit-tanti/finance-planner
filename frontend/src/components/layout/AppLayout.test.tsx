import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { AppRoutes } from "../../app/AppRoutes";
import { setSession } from "../../lib/auth/session";
import { defaultApi } from "../../test/fixtures";
import { stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";

/**
 * jsdom has no layout and loads no CSS, so this checks STRUCTURE only: that the phone bar and the
 * desktop sidebar both exist and carry the classes that show/hide them. How it really looks at each
 * screen size has to be checked in a browser (see docs/PWA-CHECKLIST.md).
 */
beforeEach(() => {
  setSession("tok", testUser);
  stubFetch(defaultApi);
});

describe("AppLayout (responsive structure)", () => {
  it("has a desktop sidebar with all 11 menus that is hidden below the md breakpoint", async () => {
    renderWithProviders(<AppRoutes />);

    const sidebar = await screen.findByRole("navigation", { name: "เมนูหลัก" });
    expect(sidebar.closest("aside")).toHaveClass("hidden", "md:flex");
    expect(within(sidebar).getAllByRole("link")).toHaveLength(11);
  });

  it('has a phone bottom bar with 4 menus plus "more" that is hidden from the md breakpoint up', async () => {
    renderWithProviders(<AppRoutes />);

    const bar = await screen.findByRole("navigation", { name: "เมนูด่วน" });
    expect(bar).toHaveClass("md:hidden");
    expect(within(bar).getAllByRole("link")).toHaveLength(4);
    expect(
      within(bar).getByRole("button", { name: "เพิ่มเติม" }),
    ).toBeInTheDocument();
  });

  it('"more" opens a phone-only sheet with every menu, and Escape closes it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRoutes />);

    await user.click(await screen.findByRole("button", { name: "เพิ่มเติม" }));
    const sheet = await screen.findByRole("dialog", { name: "เมนูทั้งหมด" });
    expect(sheet).toHaveClass("md:hidden");
    expect(within(sheet).getAllByRole("link")).toHaveLength(11);

    await user.keyboard("{Escape}");

    expect(
      screen.queryByRole("dialog", { name: "เมนูทั้งหมด" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the page content clear of the phone bar and shows the connection badge", async () => {
    renderWithProviders(<AppRoutes />);

    expect(await screen.findByRole("main")).toHaveClass("pb-28");
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
