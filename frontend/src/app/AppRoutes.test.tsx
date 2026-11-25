import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ThemeProvider } from "../components/theme/ThemeProvider";
import { AuthProvider } from "../features/auth/AuthProvider";
import { SyncProvider } from "../features/sync/SyncProvider";
import { getToken, setSession } from "../lib/auth/session";
import { defaultApi } from "../test/fixtures";
import { jsonResponse, stubFetch, testUser } from "../test/mockApi";
import { AppRoutes } from "./AppRoutes";

function renderApp(path = "/") {
  return render(
    <ThemeProvider>
      <AuthProvider>
        <SyncProvider autoSync={false}>
          <MemoryRouter initialEntries={[path]}>
            <AppRoutes />
          </MemoryRouter>
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("routing and authentication", () => {
  it("sends a visitor without a session to the login page", async () => {
    renderApp("/forecast");

    expect(
      await screen.findByRole("heading", { name: "เข้าสู่ระบบ" }),
    ).toBeInTheDocument();
  });

  it("shows the dashboard with formatted money for a signed-in user", async () => {
    setSession("tok", testUser);
    stubFetch(defaultApi);

    renderApp("/");

    expect(
      await screen.findByRole("heading", { name: "ภาพรวมการเงิน" }),
    ).toBeInTheDocument();
    expect(
      within(
        await screen.findByRole("region", { name: "เงินสดคงเหลือ" }),
      ).getByText("฿10,000.00"),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole("region", { name: "เงินที่ใช้จ่ายได้จริง" }),
      ).getByText("-฿700.00"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/ข้อมูล ณ วันที่ 19 พ\.ย\. 2569/),
    ).toBeInTheDocument();
  });

  it("opens the forecast page from a deep link", async () => {
    setSession("tok", testUser);
    stubFetch(defaultApi);

    renderApp("/forecast");

    expect(
      await screen.findByRole("heading", { name: "พยากรณ์เงินสด" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("table", { name: "ตารางพยากรณ์รายเดือน" }),
    ).toBeInTheDocument();
  });

  it("logs in and lands on the dashboard", async () => {
    const user = userEvent.setup();
    stubFetch((url) =>
      url.endsWith("/api/auth/login")
        ? jsonResponse({ user: testUser, token: "new-token" })
        : defaultApi(url),
    );

    renderApp("/login");
    await user.type(
      await screen.findByLabelText("อีเมล"),
      "somchai@example.com",
    );
    await user.type(screen.getByLabelText("รหัสผ่าน"), "password123");
    await user.click(screen.getByRole("button", { name: "เข้าสู่ระบบ" }));

    expect(
      await screen.findByRole("heading", { name: "ภาพรวมการเงิน" }),
    ).toBeInTheDocument();
    expect(getToken()).toBe("new-token");
  });

  it("shows the server message for wrong credentials", async () => {
    const user = userEvent.setup();
    stubFetch(() =>
      jsonResponse(
        { message: "x", errors: { email: ["อีเมลหรือรหัสผ่านไม่ถูกต้อง"] } },
        422,
      ),
    );

    renderApp("/login");
    await user.type(
      await screen.findByLabelText("อีเมล"),
      "somchai@example.com",
    );
    await user.type(screen.getByLabelText("รหัสผ่าน"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "เข้าสู่ระบบ" }));

    expect(
      await screen.findByText("อีเมลหรือรหัสผ่านไม่ถูกต้อง"),
    ).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });

  it("validates in the browser first and does not call the server", async () => {
    const user = userEvent.setup();
    const fetchMock = stubFetch(() => jsonResponse({}));

    renderApp("/login");
    await user.click(
      await screen.findByRole("button", { name: "เข้าสู่ระบบ" }),
    );

    expect(await screen.findByText("กรุณากรอกอีเมล")).toBeInTheDocument();
    expect(screen.getByText("กรุณากรอกรหัสผ่าน")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("locks the app when the server says the token has expired", async () => {
    setSession("expired", testUser);
    stubFetch(() => jsonResponse({ message: "Unauthenticated." }, 401));

    renderApp("/");

    expect(
      await screen.findByRole("heading", { name: "เข้าสู่ระบบ" }),
    ).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });

  it("opens offline with the remembered user and explains the failed request", async () => {
    setSession("tok", testUser);
    stubFetch(() => {
      throw new TypeError("Failed to fetch");
    });

    renderApp("/");

    expect(
      await screen.findByRole("heading", { name: "ภาพรวมการเงิน" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/เชื่อมต่อเซิร์ฟเวอร์ไม่ได้/),
    ).toBeInTheDocument();
    expect(getToken()).toBe("tok"); // offline is not a reason to sign out
  });
});
