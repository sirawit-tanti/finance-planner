import { Route, Routes } from "react-router-dom";
import { AppLayout } from "../components/layout/AppLayout";
import DashboardPage from "../features/dashboard/DashboardPage";
import LoginPage from "../features/auth/LoginPage";
import RegisterPage from "../features/auth/RegisterPage";
import SyncIssuesPage from "../features/sync/SyncIssuesPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { PlaceholderPage } from "../pages/PlaceholderPage";
import { GuestOnly, RequireAuth } from "./guards";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route
            path="transactions"
            element={<PlaceholderPage title="รายการรับ-จ่าย" step="4.5d" />}
          />
          <Route
            path="income"
            element={<PlaceholderPage title="รายรับ" step="4.5e" />}
          />
          <Route
            path="expenses"
            element={<PlaceholderPage title="รายจ่ายประจำ" step="4.5e" />}
          />
          <Route
            path="credit-cards"
            element={<PlaceholderPage title="บัตรเครดิต" step="4.5d" />}
          />
          <Route
            path="installments"
            element={<PlaceholderPage title="ผ่อนชำระ" step="4.5d" />}
          />
          <Route
            path="forecast"
            element={<PlaceholderPage title="พยากรณ์เงินสด" step="4.5c" />}
          />
          <Route
            path="what-if"
            element={<PlaceholderPage title="จำลองสถานการณ์" step="4.5d" />}
          />
          <Route
            path="savings"
            element={<PlaceholderPage title="เป้าหมายออม" step="4.5e" />}
          />
          <Route
            path="reports"
            element={<PlaceholderPage title="รายงาน" step="4.5e" />}
          />
          <Route
            path="settings"
            element={<PlaceholderPage title="ตั้งค่า" step="4.5e" />}
          />
          <Route path="sync-issues" element={<SyncIssuesPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
