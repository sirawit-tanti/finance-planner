import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { ThemeProvider } from "../components/theme/ThemeProvider";
import { AuthProvider } from "../features/auth/AuthProvider";
import { SyncProvider } from "../features/sync/SyncProvider";
import { newId } from "../lib/sync/id";
import { LocalStore } from "../lib/sync/localStore";
import { MemoryBackend } from "../lib/sync/memoryBackend";
import type { OpenStore } from "../lib/sync/openStore";

/**
 * Renders a page with the real providers. Pass the same `store` to two renders to simulate
 * closing and re-opening the app (the in-memory store survives, like IndexedDB would).
 * Call setSession(...) first: the pages need a signed-in user.
 */
export function renderWithProviders(
  ui: ReactElement,
  options: { store?: LocalStore; path?: string } = {},
) {
  const store = options.store ?? new LocalStore(new MemoryBackend(), newId);
  const openStore: OpenStore = async () => ({ store, persistent: true });

  return render(
    <ThemeProvider>
      <AuthProvider>
        <SyncProvider autoSync={false} openStore={openStore}>
          <MemoryRouter initialEntries={[options.path ?? "/"]}>
            {ui}
          </MemoryRouter>
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>,
  );
}
