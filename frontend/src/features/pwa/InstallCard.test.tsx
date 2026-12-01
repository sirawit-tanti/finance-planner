import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../test/renderApp";
import { InstallCard } from "./InstallCard";
import { captureInstallPrompt, resetInstallForTests } from "./useInstallPrompt";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
let stopCapturing: () => void;

beforeEach(() => {
  resetInstallForTests();
  stopCapturing = captureInstallPrompt(window);
});

afterEach(() => {
  stopCapturing();
  vi.restoreAllMocks();
});

function promptEvent(outcome: "accepted" | "dismissed") {
  const prompt = vi.fn(async () => undefined);
  const event = Object.assign(
    new Event("beforeinstallprompt", { cancelable: true }),
    {
      prompt,
      userChoice: Promise.resolve({ outcome }),
    },
  );

  return { event, prompt };
}

describe("InstallCard", () => {
  it("the banner stays hidden when there is nothing to offer", () => {
    const { container } = renderWithProviders(<InstallCard variant="banner" />);

    expect(container).toBeEmptyDOMElement();
  });

  it("offers the install button once the browser allows it, and installs on press", async () => {
    const user = userEvent.setup();
    const { event, prompt } = promptEvent("accepted");
    renderWithProviders(<InstallCard variant="banner" />);

    act(() => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true); // the browser's own prompt is held back
    await user.click(await screen.findByRole("button", { name: "ติดตั้งแอป" }));

    expect(prompt).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "ติดตั้งแอป" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("a declined prompt keeps the app usable and says so", async () => {
    const user = userEvent.setup();
    renderWithProviders(<InstallCard variant="section" />);

    act(() => {
      window.dispatchEvent(promptEvent("dismissed").event);
    });
    await user.click(await screen.findByRole("button", { name: "ติดตั้งแอป" }));

    expect(await screen.findByText(/ยกเลิกการติดตั้ง/)).toBeInTheDocument();
  });

  it("shows the Safari steps on iOS, and the close button remembers the choice", async () => {
    const user = userEvent.setup();
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(IPHONE);
    const first = renderWithProviders(<InstallCard variant="banner" />);

    expect(await screen.findByText(/เพิ่มไปยังหน้าจอโฮม/)).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "ปิดคำแนะนำการติดตั้ง" }),
    );
    expect(screen.queryByText(/เพิ่มไปยังหน้าจอโฮม/)).not.toBeInTheDocument();
    first.unmount();

    const second = renderWithProviders(<InstallCard variant="banner" />);
    expect(second.container).toBeEmptyDOMElement();
  });

  it("an installed app says so (and the banner disappears)", () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("standalone"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    const banner = renderWithProviders(<InstallCard variant="banner" />);
    expect(banner.container).toBeEmptyDOMElement();
    banner.unmount();

    renderWithProviders(<InstallCard variant="section" />);
    expect(screen.getByText("ติดตั้งแอปบนอุปกรณ์นี้แล้ว")).toBeInTheDocument();
  });
});
