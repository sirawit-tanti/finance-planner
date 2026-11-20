import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiRequest, setUnauthorizedHandler } from "../../lib/api/client";
import { ApiError } from "../../lib/api/errors";
import {
  authResponseSchema,
  meResponseSchema,
  type User,
} from "../../lib/api/schemas";
import {
  clearSession,
  getCachedUser,
  getToken,
  saveUser,
  setSession,
} from "../../lib/auth/session";
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
} from "./authContext";

interface AuthState {
  status: AuthStatus;
  user: User | null;
}

/**
 * A stored token + remembered user means "signed in" right away, so the app opens offline
 * without waiting for the network. The server confirms in the background; a 401 locks the app.
 */
function initialState(): AuthState {
  if (getToken() === null) return { status: "unauthenticated", user: null };

  const cached = getCachedUser();

  return cached
    ? { status: "authenticated", user: cached }
    : { status: "loading", user: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(initialState);

  const clear = useCallback(() => {
    clearSession();
    setState({ status: "unauthenticated", user: null });
  }, []);

  // Declared first: effects run in order, and the check below may trigger the handler.
  useEffect(() => {
    setUnauthorizedHandler(clear);

    return () => setUnauthorizedHandler(null);
  }, [clear]);

  useEffect(() => {
    if (getToken() === null) return;

    const controller = new AbortController();
    apiRequest("/api/auth/me", {
      schema: meResponseSchema,
      signal: controller.signal,
    })
      .then(({ user }) => {
        saveUser(user);
        setState({ status: "authenticated", user });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) return; // the handler already locked the app

        // Offline or the server is down: keep working with the remembered user, if there is one.
        const cached = getCachedUser();
        setState(
          cached
            ? { status: "authenticated", user: cached }
            : { status: "unauthenticated", user: null },
        );
      });

    return () => controller.abort();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await apiRequest("/api/auth/login", {
      method: "POST",
      body: { email, password, device_name: "web" },
      schema: authResponseSchema,
    });
    setSession(result.token, result.user);
    setState({ status: "authenticated", user: result.user });
  }, []);

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const result = await apiRequest("/api/auth/register", {
        method: "POST",
        body: { name, email, password, device_name: "web" },
        schema: authResponseSchema,
      });
      setSession(result.token, result.user);
      setState({ status: "authenticated", user: result.user });
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch {
      // Offline: the device still signs out. (The server token stays valid until it expires.)
    }
    clear();
  }, [clear]);

  const value = useMemo<AuthContextValue>(
    () => ({ status: state.status, user: state.user, login, register, logout }),
    [state, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
