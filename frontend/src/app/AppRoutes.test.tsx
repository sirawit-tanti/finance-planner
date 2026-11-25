import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ThemeProvider } from "../components/theme/ThemeProvider";
import { AuthProvider } from "../features/auth/AuthProvider";
import { SyncProvider } from "../features/sync/SyncProvider";
import { getToken, setSession } from "../lib/auth/session";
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

const dashboard = {
  data: {
    as_of: "2026-11-19",
    cash_now: "10000.00",
    free_to_spend: "-700.00",
    emergency_fund: "3000.00",
  },
};

describe("routing and authentication", () => {
  it("sends a visitor without a session to the login page", async () => {
    renderApp("/forecast");

    expect(
      await screen.findByRole("heading", { name: "เข้าสู่ระบบ" }),
    ).toBeInTheDocument();
  });

  it("shows the dashboard with formatted money for a signed-in user", async () => {
    setSession("tok", testUser);
    stubFetch((url) =>
      url.endsWith("/api/auth/me")
        ? jsonResponse({ user: testUser })
        : jsonResponse(dashboard),
    );

    renderApp("/");

    expect(
      await screen.findByRole("heading", { name: "ภาพรวมการเงิน" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("฿10,000.00")).toBeInTheDocument();
    expect(screen.getByText("-฿700.00")).toBeInTheDocument();
    expect(screen.getByText(/19 พ\.ย\. 2569/)).toBeInTheDocument();
  });

  it("logs in and lands on the dashboard", async () => {
    const user = userEvent.setup();
    stubFetch((url) => {
      if (url.endsWith("/api/auth/login"))
        return jsonResponse({ user: testUser, token: "new-token" });
      if (url.endsWith("/api/dashboard")) return jsonResponse(dashboard);
      return jsonResponse({ message: "not found" }, 404);
    });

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
