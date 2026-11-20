import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ThemeProvider } from "./ThemeProvider";
import { useTheme } from "./themeContext";

function Probe() {
  const { mode, resolved, setMode } = useTheme();

  return (
    <button type="button" onClick={() => setMode("dark")}>
      {mode}/{resolved}
    </button>
  );
}

describe("ThemeProvider", () => {
  it("follows the system by default and switches to dark on request", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    expect(screen.getByRole("button")).toHaveTextContent("system/light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    await user.click(screen.getByRole("button"));

    expect(screen.getByRole("button")).toHaveTextContent("dark/dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("finance.theme")).toBe("dark");
  });

  it("restores the saved preference", () => {
    localStorage.setItem("finance.theme", "light");
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );

    expect(screen.getByRole("button")).toHaveTextContent("light/light");
  });
});
