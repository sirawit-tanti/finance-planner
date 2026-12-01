import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { offlineApi } from "../../test/fixtures";
import { stubFetch, testUser } from "../../test/mockApi";
import { renderWithProviders } from "../../test/renderApp";
import { UpdateBanner } from "./UpdateBanner";
import {
  initServiceWorker,
  resetServiceWorkerForTests,
  type Register,
} from "./useServiceWorker";

type Callbacks = { onNeedRefresh?: () => void; onOfflineReady?: () => void };
let callbacks: Callbacks;
const update = vi.fn(async () => undefined);

beforeEach(() => {
  resetServiceWorkerForTests();
  update.mockClear();
  initServiceWorker(((options: Callbacks) => {
    callbacks = options;

    return update;
  }) as unknown as Register);
});

describe("UpdateBanner", () => {
  it("shows nothing until the browser reports something", () => {
    renderWithProviders(<UpdateBanner />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("offers an update, and only reloads when the user presses the button", async () => {
    const user = userEvent.setup();
    renderWithProviders(<UpdateBanner />);

    act(() => callbacks.onNeedRefresh?.());
    expect(await screen.findByText("มีเวอร์ชันใหม่ของแอป")).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "อัปเดตตอนนี้" }));

    expect(update).toHaveBeenCalledWith(true);
  });

  it('"later" hides the banner without updating', async () => {
    const user = userEvent.setup();
    renderWithProviders(<UpdateBanner />);
    act(() => callbacks.onNeedRefresh?.());

    await user.click(await screen.findByRole("button", { name: "ไว้ทีหลัง" }));

    expect(screen.queryByText("มีเวอร์ชันใหม่ของแอป")).not.toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it("tells the user that unsynced changes stay on the device", async () => {
    setSession("tok", testUser);
    stubFetch(offlineApi);
    const store = new LocalStore(new MemoryBackend(), newId);
    await store.enqueue({
      entity: "transactions",
      action: "create",
      entityId: "t1",
      payload: { name: "x" },
    });
    renderWithProviders(<UpdateBanner />, { store });

    act(() => callbacks.onNeedRefresh?.());

    expect(await screen.findByText(/ยังอยู่ในเครื่อง/)).toBeInTheDocument();
  });

  it("says when the app is ready to work offline, and can be closed", async () => {
    const user = userEvent.setup();
    renderWithProviders(<UpdateBanner />);

    act(() => callbacks.onOfflineReady?.());
    expect(
      await screen.findByText("พร้อมใช้งานออฟไลน์แล้ว"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "ปิด" }));

    expect(
      screen.queryByText("พร้อมใช้งานออฟไลน์แล้ว"),
    ).not.toBeInTheDocument();
  });
});
