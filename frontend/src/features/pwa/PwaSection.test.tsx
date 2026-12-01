import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../test/renderApp";
import { PwaSection } from "./PwaSection";
import { resetInstallForTests } from "./useInstallPrompt";
import { resetServiceWorkerForTests } from "./useServiceWorker";

const SHELL = "workbox-precache-v2-http://localhost:5173/";
let data: Record<string, string[]>;

function stubCaches() {
  vi.stubGlobal("caches", {
    keys: async () => Object.keys(data),
    delete: async (name: string) => {
      const had = name in data;
      delete data[name];

      return had;
    },
    open: async (name: string) => ({
      keys: async () => (data[name] ?? []).map((url) => ({ url })),
    }),
  });
}

function stubStorage(persisted: boolean, persist = vi.fn(async () => true)) {
  Object.defineProperty(navigator, "storage", {
    configurable: true,
    value: {
      estimate: async () => ({ usage: 5_000_000, quota: 100_000_000 }),
      persisted: async () => persisted,
      persist,
    },
  });

  return persist;
}

beforeEach(() => {
  resetServiceWorkerForTests();
  resetInstallForTests();
  data = { [SHELL]: ["http://localhost:5173/index.html"] };
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "storage");
  Reflect.deleteProperty(navigator, "serviceWorker");
  vi.restoreAllMocks();
});

describe("PwaSection", () => {
  it("shows how much space is used and reports a clean cache", async () => {
    stubStorage(true);
    stubCaches();
    renderWithProviders(<PwaSection />);

    expect(
      await screen.findByText(/ใช้ไป 4\.8 MB จาก 95\.4 MB \(5%\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/เก็บข้อมูลของแอปไว้ถาวรแล้ว/)).toBeInTheDocument();
    expect(screen.getByText(/ไม่พบข้อมูลจาก API ในแคช/)).toBeInTheDocument();
    expect(screen.getByText(/1 ชุด/)).toBeInTheDocument();
  });

  it("warns when financial data has leaked into the browser cache", async () => {
    data.leak = ["http://localhost:8000/api/dashboard"];
    stubCaches();
    renderWithProviders(<PwaSection />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /พบข้อมูลจาก API ในแคช.*1 รายการ/,
    );
  });

  it("asks the browser to keep the data when it has not promised to", async () => {
    const user = userEvent.setup();
    const persist = stubStorage(false);
    stubCaches();
    renderWithProviders(<PwaSection />);

    await user.click(
      await screen.findByRole("button", {
        name: "ขอให้เบราว์เซอร์เก็บข้อมูลถาวร",
      }),
    );

    expect(persist).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("เบราว์เซอร์จะเก็บข้อมูลของแอปไว้ถาวร"),
    ).toBeInTheDocument();
  });

  it("clearing removes only the app shell, unregisters the worker and reloads", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    data.other = ["http://x/y"];
    stubCaches();
    const unregister = vi.fn(async () => true);
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { getRegistrations: async () => [{ unregister }] },
    });
    const reload = vi.fn();
    renderWithProviders(<PwaSection reload={reload} />);

    await user.click(
      await screen.findByRole("button", { name: "ล้างแคชของแอป" }),
    );

    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(unregister).toHaveBeenCalledTimes(1);
    expect(Object.keys(data)).toEqual(["other"]);
  });

  it("does not clear anything if the user says no", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    stubCaches();
    const reload = vi.fn();
    renderWithProviders(<PwaSection reload={reload} />);

    await user.click(
      await screen.findByRole("button", { name: "ล้างแคชของแอป" }),
    );

    expect(reload).not.toHaveBeenCalled();
    expect(Object.keys(data)).toEqual([SHELL]);
  });

  it("works in a browser with none of these APIs", async () => {
    renderWithProviders(<PwaSection />);

    expect(
      await screen.findByText(/ไม่แจ้งขนาดพื้นที่จัดเก็บ/),
    ).toBeInTheDocument();
  });
});
