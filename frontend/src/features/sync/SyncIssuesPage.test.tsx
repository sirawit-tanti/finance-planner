import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ThemeProvider } from "../../components/theme/ThemeProvider";
import { setSession } from "../../lib/auth/session";
import { newId } from "../../lib/sync/id";
import { LocalStore } from "../../lib/sync/localStore";
import { MemoryBackend } from "../../lib/sync/memoryBackend";
import { jsonResponse, stubFetch, testUser } from "../../test/mockApi";
import { AuthProvider } from "../auth/AuthProvider";
import SyncIssuesPage from "./SyncIssuesPage";
import { SyncProvider } from "./SyncProvider";

async function storeWithAConflict(): Promise<LocalStore> {
  const store = new LocalStore(new MemoryBackend(), newId);
  await store.applyPull(
    [
      {
        entity: "transactions",
        id: "t1",
        version: 1,
        server_seq: 1,
        deleted: false,
        data: { id: "t1", version: 1, name: "ข้าว", amount: "100.00" },
      },
    ],
    { cursor: 1, dataVersion: 1, settings: null, serverTime: "t" },
  );
  await store.enqueue({
    entity: "transactions",
    action: "update",
    entityId: "t1",
    payload: { name: "ข้าว", amount: "200.00" },
  });
  const [op] = await store.nextPushBatch(10);
  await store.failOp(op!.seq, "conflict", {
    code: "version_mismatch",
    message: "ข้อมูลบน Server ถูกแก้ไขไปแล้ว",
    serverRow: {
      id: "t1",
      version: 2,
      deleted_at: null,
      name: "ข้าว",
      amount: "150.00",
    },
  });

  return store;
}

function renderPage(store: LocalStore) {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <SyncProvider
          autoSync={false}
          openStore={async () => ({ store, persistent: true })}
        >
          <MemoryRouter>
            <SyncIssuesPage />
          </MemoryRouter>
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("SyncIssuesPage", () => {
  it("shows both versions of a conflict and lets the user take the server one", async () => {
    const user = userEvent.setup();
    setSession("tok", testUser);
    stubFetch((url) =>
      url.endsWith("/api/auth/me")
        ? jsonResponse({ user: testUser })
        : jsonResponse({}, 500),
    );
    const store = await storeWithAConflict();

    renderPage(store);

    expect(await screen.findByText("฿200.00")).toBeInTheDocument(); // mine
    expect(screen.getByText("฿150.00")).toBeInTheDocument(); // the server's
    expect(
      screen.getByText("ข้อมูลบน Server ถูกแก้ไขไปแล้ว"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "ใช้ของ Server" }));

    await waitFor(() =>
      expect(screen.queryByText("฿200.00")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("ไม่มีรายการที่ต้องตรวจสอบ")).toBeInTheDocument();
    expect((await store.getRecord("transactions", "t1"))?.data.amount).toBe(
      "150.00",
    );
  });

  it('offers "send again" for a version clash', async () => {
    setSession("tok", testUser);
    stubFetch((url) =>
      url.endsWith("/api/auth/me")
        ? jsonResponse({ user: testUser })
        : jsonResponse({}, 500),
    );

    renderPage(await storeWithAConflict());

    expect(
      await screen.findByRole("button", { name: "ส่งการแก้ไขของฉันใหม่" }),
    ).toBeInTheDocument();
  });
});
