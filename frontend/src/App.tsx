import { BrowserRouter } from "react-router-dom";
import { AppRoutes } from "./app/AppRoutes";
import { ThemeProvider } from "./components/theme/ThemeProvider";
import { AuthProvider } from "./features/auth/AuthProvider";
import { UpdateBanner } from "./features/pwa/UpdateBanner";
import { EraBoundary } from "./features/settings/EraBoundary";
import { EraSync } from "./features/settings/EraSync";
import { SyncProvider } from "./features/sync/SyncProvider";

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SyncProvider>
          <EraSync />
          <UpdateBanner />
          <BrowserRouter>
            <EraBoundary>
              <AppRoutes />
            </EraBoundary>
          </BrowserRouter>
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
